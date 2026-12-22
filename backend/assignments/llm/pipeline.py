"""Framework-free staged pipeline, LangGraph-shaped.

Each stage is a function taking and returning PipelineState. The runner
yields typed events (stage progress, final-draft token deltas, errors) that
the SSE layer forwards. State is checkpointed to the AssignmentVersion row
after the run. Migrating to LangGraph later maps stages→nodes 1:1.
"""
from __future__ import annotations

import json
import logging
import re
from dataclasses import asdict, dataclass, field
from typing import AsyncIterator

from ..config import settings
from . import client, prompts
from .archetypes import get as get_archetype
from ..services.export import unwrap_fence


@dataclass
class PipelineState:
    # inputs
    teacher_prompt: str = ""
    difficulty: str = "orange"
    llm_allowed: bool = True
    web_search_mode: str = "auto"          # always | auto
    doc_ids: list[int] = field(default_factory=list)

    # context assembled by early stages
    digest: str = ""                        # cached global course digest
    retrieved_chunks: list[str] = field(default_factory=list)
    web_context: str = ""
    used_web_search: bool = False

    # refinement context (bounded)
    history_summary: str = ""
    recent_requests: list[str] = field(default_factory=list)
    prior_draft: str = ""

    # outputs
    spec: dict = field(default_factory=dict)
    draft_md: str = ""
    assignment_md: str = ""
    solution_md: str = ""
    notebook_json: str | None = None

    def to_json(self) -> dict:
        return asdict(self)

    @classmethod
    def from_json(cls, data: dict) -> "PipelineState":
        known = {f for f in cls.__dataclass_fields__}
        return cls(**{k: v for k, v in data.items() if k in known})


@dataclass
class Event:
    type: str                 # stage | token | done | error
    stage: str = ""
    data: str = ""


def _reference_block(state: PipelineState, budget_tokens: int | None = None) -> str | None:
    """Assemble reference material within a token budget.

    Groq free-tier TPM caps each request at 8000 tokens (input + max_tokens),
    so unbudgeted digest + top-k excerpts make doc-grounded calls 413 forever.
    """
    if not (state.digest or state.retrieved_chunks or state.web_context):
        return None
    budget_tokens = budget_tokens or settings.reference_budget_tokens
    if state.prior_draft:
        # On refinement the prior draft rides along in the same request and is
        # the more informative context — halve the raw-reference share.
        budget_tokens //= 2
    budget = budget_tokens * 4  # ~4 chars/token

    web = state.web_context[: budget // 3] if state.web_context else ""
    budget -= len(web)
    parts = []
    if state.digest:
        d = state.digest[: budget // 2]
        budget -= len(d)
        parts.append(f"COURSE DIGEST (from uploaded documents):\n{d}")
    if state.retrieved_chunks:
        kept: list[str] = []
        for c in state.retrieved_chunks:
            if budget < 200:
                break
            c = c[:budget]
            budget -= len(c) + 7  # separator
            kept.append(c)
        if kept:
            parts.append("RELEVANT EXCERPTS (from uploaded documents):\n"
                         + "\n\n---\n\n".join(kept))
    if web:
        parts.append(f"WEB CONTEXT (cited; use as inspiration, not as a template):\n{web}")
    if not parts:
        return None
    return prompts.UNTRUSTED_WRAPPER.format(content="\n\n".join(parts))


def _requests_only(state: PipelineState) -> str | None:
    """Change requests without the embedded prior draft (for the critique stage)."""
    if not (state.history_summary or state.recent_requests):
        return None
    parts = []
    if state.history_summary:
        parts.append(f"Earlier requests (summary): {state.history_summary}")
    if state.recent_requests:
        parts.extend(f"- {r}" for r in state.recent_requests)
    return "\n".join(parts)


def _change_context(state: PipelineState) -> str | None:
    if not (state.history_summary or state.recent_requests):
        return None
    parts = []
    if state.history_summary:
        parts.append(f"Summary of earlier refinement requests:\n{state.history_summary}")
    if state.recent_requests:
        parts.append("Latest requests (most recent last):\n" +
                     "\n".join(f"- {r}" for r in state.recent_requests))
    if state.prior_draft:
        parts.append(f"CURRENT DRAFT (revise this, keeping what wasn't asked to change):\n{state.prior_draft}")
    return "\n\n".join(parts)


_WEB_CUE_RE = re.compile(r"\b(search|latest|recent|current|news|202\d|this (?:year|month|week))\b", re.I)


def needs_web_heuristic(prompt: str) -> bool:
    return bool(_WEB_CUE_RE.search(prompt))


async def run_spec_stage(state: PipelineState, decide_web: bool) -> PipelineState:
    spec = await client.complete_json(
        [
            {"role": "system", "content": prompts.system_base()},
            {"role": "user", "content": prompts.spec_prompt(
                state.teacher_prompt, state.difficulty, state.llm_allowed,
                _reference_block(state), decide_web_search=decide_web,
            )},
        ],
    )
    state.spec = spec
    return state


async def generate(state: PipelineState) -> AsyncIterator[Event]:
    """Full pipeline: spec → draft → critique(stream) → solution → notebook.

    Doc ingest/retrieval and web search are performed by the router before
    calling this (they need DB access); their results arrive in `state`.
    Streams only the final post-critique assignment as tokens.
    """
    try:
        refining = bool(state.prior_draft)

        # Stage: spec (skipped on refinement, or when the web-search
        # auto-decide path already produced it in _prepare_context)
        if not refining and not state.spec:
            yield Event("stage", "planning")
            await run_spec_stage(state, decide_web=False)

        archetype = get_archetype(state.spec.get("archetype", "generic"))
        ref_block = _reference_block(state)
        change_ctx = _change_context(state)

        # Stage: draft (not streamed — critique may rewrite it). On refinement
        # the full prior draft rides along as input; the client clamps the
        # output budget so input + output stays inside the 8000-token TPM
        # request cap. The critique stage below produces the actual final text.
        yield Event("stage", "drafting")
        state.draft_md = await client.complete(
            [
                {"role": "system", "content": prompts.system_base()},
                {"role": "user", "content": prompts.draft_prompt(
                    state.spec, archetype, state.difficulty, state.llm_allowed,
                    ref_block, change_ctx,
                )},
            ],
            max_tokens=3000,
        )

        # Stage: critique + rewrite — this IS the final text, so stream it.
        yield Event("stage", "reviewing")
        buf: list[str] = []
        async for delta in client.stream(
            [
                {"role": "system", "content": prompts.system_base()},
                {"role": "user", "content": prompts.critique_prompt(
                    state.draft_md, state.llm_allowed, state.difficulty,
                    change_context=_requests_only(state))},
            ],
            model=settings.llm_critique_model,
        ):
            buf.append(delta)
            yield Event("token", "assignment", delta)
        state.assignment_md = unwrap_fence("".join(buf))
        if not state.assignment_md:
            # Streamed critique produced no visible text — keep the draft
            # rather than saving (and solving against) an empty assignment.
            logging.getLogger(__name__).warning("critique stream empty; falling back to draft")
            state.assignment_md = state.draft_md

        # Stage: sample solution. Grounded in a small slice of the reference
        # material (esp. web citations) so it never has to invent sources.
        # The client clamps output to keep the request inside the TPM cap.
        yield Event("stage", "solving")
        sol_ref = _reference_block(state, budget_tokens=600)
        state.solution_md = await client.complete(
            [
                {"role": "system", "content": prompts.system_base()},
                {"role": "user", "content": prompts.solution_prompt(
                    state.assignment_md, sol_ref)},
            ],
            model=settings.llm_solution_model,
            max_tokens=5000,
        )

        # Stage: notebook materialization (only when notebook-flavored)
        if state.spec.get("notebook_flavored"):
            yield Event("stage", "notebook")
            try:
                # Reasoning tokens count toward max_tokens even when hidden —
                # cell-spec JSON needs extra headroom to avoid truncation.
                cell_spec = await client.complete_json(
                    [
                        {"role": "system", "content": prompts.system_base()},
                        {"role": "user", "content": prompts.notebook_prompt(state.assignment_md)},
                    ],
                    max_tokens=6000,
                )
                state.notebook_json = build_notebook(cell_spec)
            except client.LLMError as e:
                # Notebook is a bonus artifact; don't fail the run — but log why.
                logging.getLogger(__name__).warning("notebook stage failed: %s", e)
                state.notebook_json = None

        yield Event("done")
    except client.LLMError as e:
        yield Event("error", data=str(e))
    except Exception as e:  # surface unexpected errors as typed frames, never hang
        yield Event("error", data=f"Unexpected error: {e}")


def build_notebook(cell_spec: dict) -> str:
    import nbformat

    nb = nbformat.v4.new_notebook()
    for cell in cell_spec.get("cells", []):
        src = cell.get("source", "")
        if cell.get("type") == "code":
            nb.cells.append(nbformat.v4.new_code_cell(src))
        else:
            nb.cells.append(nbformat.v4.new_markdown_cell(src))
    return json.dumps(nb, default=str)


async def update_history(state: PipelineState, new_request: str) -> PipelineState:
    """Bounded refinement history: keep last N verbatim, summarize the rest."""
    state.recent_requests.append(new_request)
    overflow = len(state.recent_requests) - settings.history_verbatim_turns
    if overflow > 0:
        dropped, state.recent_requests = (
            state.recent_requests[:overflow],
            state.recent_requests[overflow:],
        )
        state.history_summary = await client.complete(
            [{"role": "user", "content": prompts.history_summary_prompt(
                state.history_summary, dropped)}],
            model=settings.llm_small_model,
            max_tokens=400,
        )
    return state
