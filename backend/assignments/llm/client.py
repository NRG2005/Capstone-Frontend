"""OpenAI-compatible LLM client with ops rails.

Points at Groq now; point LLM_BASE_URL at Ollama/vLLM later for local hosting.
Rails: retry-with-backoff on 429/5xx, max_tokens budget, reasoning hidden,
semaphore throttling for fan-out stages.
"""
import asyncio
import itertools
import json
import logging
import os
import random
import re
from typing import AsyncIterator

from openai import APIStatusError, AsyncOpenAI, RateLimitError

from ..config import settings

log = logging.getLogger(__name__)

# Placeholder key keeps import working before .env is configured (local
# servers like Ollama don't need a real key anyway); Groq rejects at call time
# with a clear error if the key is truly missing.
def _api_keys() -> list[str]:
    keys = [settings.groq_api_key]
    if "groq.com" in settings.llm_base_url:       # the numbered keys are Groq's; never send them anywhere else
        keys += [os.getenv(f"GROQ_API_KEY_{i}", "").strip() for i in range(1, 11)]
    return list(dict.fromkeys(k for k in keys if k)) or ["missing-api-key"]


_keys = _api_keys()
# With several keys, a refused call moves to the next key at once instead of the SDK sleeping on the same one.
_clients = [AsyncOpenAI(api_key=k, base_url=settings.llm_base_url, max_retries=0 if len(_keys) > 1 else 2)
            for k in _keys]
_key_turn = itertools.count()


async def _create_completion(**kwargs):
    """Groq's free tier limits tokens per minute per key: start on the next key each call and try the rest on a 429.
    Only when every key is exhausted does the error reach the back-off in _with_retries."""
    start = next(_key_turn) % len(_clients)
    for client in _clients[start:] + _clients[:start]:
        try:
            return await client.chat.completions.create(**kwargs)
        except RateLimitError as e:
            refused = e
    raise refused
_digest_sem = asyncio.Semaphore(settings.digest_max_concurrency)


class LLMError(Exception):
    """Surfaced to the frontend as a typed SSE error frame."""


def _extra_body(model: str, no_reasoning: bool = False) -> dict:
    # Groq reasoning models emit <think> tokens unless hidden. Harmless no-op
    # for non-reasoning models; local servers ignore unknown fields.
    if "qwen3" in model or "deepseek-r1" in model:
        if no_reasoning:
            # Hidden reasoning still counts toward max_tokens; when it eats the
            # whole budget the visible answer is empty — the retry disables it.
            return {"reasoning_effort": "none"}
        return {"reasoning_format": settings.reasoning_format}
    if "gpt-oss" in model:
        # gpt-oss reasoning arrives on a separate channel; keep effort low for
        # checklist-style tasks and never mix it into content.
        return {"reasoning_effort": "low"}
    return {}


_THINK_RE = re.compile(r"<think>.*?</think>\s*", re.DOTALL)


def _strip_think(text: str) -> str:
    return _THINK_RE.sub("", text)


# Groq free tier caps a single request (input + max_tokens) at 8000 tokens.
# We clamp max_tokens before sending so we never structurally exceed it, and
# shrink-and-retry if the server's token count still trips the cap.
_TPM_REQUEST_CAP = 8000
_TOKEN_MARGIN = 250       # role scaffolding + ~4-chars/token estimate skew
_MIN_OUTPUT_TOKENS = 500  # below this an answer isn't worth attempting
_TOO_LARGE_RE = re.compile(r"Limit\s+(\d+),\s*Requested\s+(\d+)", re.I)


def _approx_input_tokens(messages: list[dict]) -> int:
    return sum(len(m["content"]) for m in messages) // 4 + 8 * len(messages)


def _clamp_max_tokens(messages: list[dict], requested_max: int) -> int:
    """Fit output under the per-request TPM cap; fail fast if input alone won't.

    The provider bills input + max_tokens against one 8000-token bucket, so a
    request that can never fit is rejected here with a clear message instead of
    burning the whole retry budget on identical 413s.
    """
    approx_in = _approx_input_tokens(messages)
    ceiling = _TPM_REQUEST_CAP - _TOKEN_MARGIN - approx_in
    if ceiling < _MIN_OUTPUT_TOKENS:
        raise LLMError(
            f"Prompt is ~{approx_in} tokens, over the free-tier "
            f"{_TPM_REQUEST_CAP}-token-per-request budget. Reduce input size "
            f"(fewer/smaller documents or shorter context) or upgrade the tier."
        )
    clamped = min(requested_max, ceiling)
    if clamped < requested_max:
        log.info("clamped max_tokens %d→%d (input ~%d tok)", requested_max, clamped, approx_in)
    return clamped


async def _create_with_shrink(create_fn, messages: list[dict], requested_max: int):
    """Call create_fn(max_tokens); on a 413 'request too large', shrink the
    output budget by the reported overflow and retry immediately (the window
    never clears for an oversized request, so sleeping wouldn't help)."""
    budget = _clamp_max_tokens(messages, requested_max)
    for _ in range(3):
        try:
            return await create_fn(budget)
        except APIStatusError as e:
            if e.status_code != 413:
                raise
            detail = ""
            try:
                detail = e.response.json().get("error", {}).get("message", "")
            except Exception:
                pass
            m = _TOO_LARGE_RE.search(detail)
            # Only structural overflow (this request > limit) is shrinkable;
            # a plain per-minute window exhaustion re-raises for _with_retries.
            if not m or int(m.group(2)) <= int(m.group(1)):
                raise
            limit, requested = int(m.group(1)), int(m.group(2))
            new_budget = budget - (requested - limit) - 150
            if new_budget < _MIN_OUTPUT_TOKENS:
                raise LLMError(
                    f"Prompt exceeds the free-tier {_TPM_REQUEST_CAP}-token request "
                    f"limit even at minimum output. Reduce input size or upgrade the tier."
                ) from e
            log.warning("413 request-too-large: shrinking max_tokens %d→%d", budget, new_budget)
            budget = new_budget
    raise LLMError("Could not fit the request under the free-tier token limit.")


async def _with_retries(fn):
    delay = settings.llm_retry_base_delay
    for attempt in range(settings.llm_max_retries + 1):
        try:
            return await fn()
        except RateLimitError as e:
            if attempt == settings.llm_max_retries:
                raise LLMError("Rate limited by the LLM provider; try again shortly.") from e
            delay = max(delay, 12.0)  # TPM windows are per-minute; short retries just burn attempts
        except APIStatusError as e:
            # 413 on Groq = per-minute token limit ("request too large ... TPM"),
            # which clears when the window resets — retryable like a 429.
            if e.status_code == 413:
                detail = ""
                try:
                    detail = e.response.json().get("error", {}).get("message", "")
                except Exception:
                    pass
                log.warning("413 TPM (attempt %d/%d): %s",
                            attempt + 1, settings.llm_max_retries + 1, detail[:300])
                if attempt == settings.llm_max_retries:
                    raise LLMError(
                        "Free-tier token-per-minute limit hit; wait a minute and retry."
                    ) from e
                delay = max(delay, 20.0)
            elif e.status_code < 500 or attempt == settings.llm_max_retries:
                detail = ""
                try:
                    detail = e.response.json().get("error", {}).get("message", "")[:200]
                except Exception:
                    pass
                raise LLMError(
                    f"LLM provider error ({e.status_code}){': ' + detail if detail else '.'}"
                ) from e
        await asyncio.sleep(delay + random.uniform(0, 1))
        delay *= 2


async def _complete(
    messages: list[dict],
    *,
    model: str | None = None,
    max_tokens: int | None = None,
    temperature: float | None = None,
    json_mode: bool = False,
    throttled: bool = False,
) -> str:
    """Non-streaming completion. Returns assistant text (reasoning stripped)."""
    model = model or settings.llm_model
    log.info("LLM call: model=%s prompt_chars=%d (~%d tok) max_tokens=%d json=%s",
             model, sum(len(m["content"]) for m in messages),
             sum(len(m["content"]) for m in messages) // 4,
             max_tokens or settings.llm_max_tokens, json_mode)

    def _mk_call(no_reasoning: bool):
        async def _call():
            async def _create(budget: int):
                kwargs = dict(
                    model=model,
                    messages=messages,
                    max_tokens=budget,
                    temperature=settings.llm_temperature if temperature is None else temperature,
                    extra_body=_extra_body(model, no_reasoning),
                )
                if json_mode:
                    kwargs["response_format"] = {"type": "json_object"}
                return await _create_completion(**kwargs)

            resp = await _create_with_shrink(
                _create, messages, max_tokens or settings.llm_max_tokens)
            choice = resp.choices[0]
            return _strip_think(choice.message.content or ""), choice.finish_reason
        return _call

    async def _run():
        text, finish = await _with_retries(_mk_call(False))
        if not text.strip() or finish == "length":
            # Hidden reasoning counts toward max_tokens: it can leave the
            # visible answer empty or cut off mid-sentence. Retry once with
            # reasoning disabled so the full budget goes to visible text.
            log.warning("completion %s from %s; retrying with reasoning off",
                        "empty" if not text.strip() else "truncated", model)
            retry_text, retry_finish = await _with_retries(_mk_call(True))
            if retry_finish == "length":
                log.warning("still truncated at max_tokens with reasoning off (model=%s)", model)
            if len(retry_text.strip()) > len(text.strip()):
                text = retry_text
        return text

    if throttled:
        async with _digest_sem:
            return await _run()
    return await _run()


def _extract_json(raw: str) -> dict:
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", raw, re.DOTALL)  # outermost object
        if m:
            try:
                return json.loads(m.group(0))
            except json.JSONDecodeError:
                pass
        raise LLMError("Model returned malformed JSON.")


async def complete_json(messages: list[dict], **kwargs) -> dict:
    """JSON completion. Groq's strict JSON mode 400s (json_validate_failed)
    when the model emits imperfect JSON — fall back to a plain completion
    and extract the object ourselves."""
    try:
        raw = await complete(messages, json_mode=True, **kwargs)
    except LLMError as e:
        if "400" not in str(e):
            raise
        raw = await complete(messages, json_mode=False, **kwargs)
    return _extract_json(raw)


async def _stream(
    messages: list[dict],
    *,
    model: str | None = None,
    max_tokens: int | None = None,
    temperature: float | None = None,
) -> AsyncIterator[str]:
    """Streaming completion yielding text deltas (used for the final draft only)."""
    model = model or settings.llm_model
    log.info("LLM stream: model=%s prompt_chars=%d (~%d tok) max_tokens=%d",
             model, sum(len(m["content"]) for m in messages),
             sum(len(m["content"]) for m in messages) // 4,
             max_tokens or settings.llm_max_tokens)

    async def _open():
        async def _create(budget: int):
            return await _create_completion(
                model=model,
                messages=messages,
                max_tokens=budget,
                temperature=settings.llm_temperature if temperature is None else temperature,
                extra_body=_extra_body(model),
                stream=True,
            )

        return await _create_with_shrink(
            _create, messages, max_tokens or settings.llm_max_tokens)

    resp = await _with_retries(_open)
    in_think = False
    async for chunk in resp:
        delta = chunk.choices[0].delta.content if chunk.choices else None
        if not delta:
            continue
        # Defensive: strip <think> spans if the provider ignores reasoning_format.
        # Text outside the span must survive even when it shares a delta with a tag.
        while delta:
            if in_think:
                if "</think>" in delta:
                    in_think = False
                    delta = delta.split("</think>", 1)[1]
                else:
                    delta = ""
            elif "<think>" in delta:
                before, delta = delta.split("<think>", 1)
                in_think = True
                if before:
                    yield before
            else:
                yield delta
                delta = ""


# ── model fallback ───────────────────────────────────────────────────────────
# Different API keys can see different models. If a stage's dedicated model (critique / solution /
# small) is not available to the key, remember that and use the primary model for it instead of
# failing the whole run.
_unavailable_models: set[str] = set()


def _model_missing(exc: Exception) -> bool:
    text = str(exc).lower()
    return "model_not_found" in text or ("model" in text and ("does not exist" in text or "do not have access" in text))


def _pick(model: str | None) -> str:
    m = model or settings.llm_model
    return settings.llm_model if m in _unavailable_models else m


async def complete(messages: list[dict], *, model: str | None = None, **kw) -> str:
    """Non-streaming completion. Returns assistant text (reasoning stripped)."""
    m = _pick(model)
    try:
        return await _complete(messages, model=m, **kw)
    except Exception as e:
        if m != settings.llm_model and _model_missing(e):
            log.warning("model %s is not available to this key — using %s", m, settings.llm_model)
            _unavailable_models.add(m)
            return await _complete(messages, model=settings.llm_model, **kw)
        raise


async def stream(messages: list[dict], *, model: str | None = None, **kw) -> AsyncIterator[str]:
    """Streaming completion yielding text deltas (used for the final draft only)."""
    m = _pick(model)
    started = False
    try:
        async for piece in _stream(messages, model=m, **kw):
            started = True
            yield piece
    except Exception as e:
        if started or m == settings.llm_model or not _model_missing(e):
            raise
        log.warning("model %s is not available to this key — using %s", m, settings.llm_model)
        _unavailable_models.add(m)
        async for piece in _stream(messages, model=settings.llm_model, **kw):
            yield piece
