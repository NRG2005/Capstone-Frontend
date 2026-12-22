"""Optional web context. Provider interface: Tavily now, SearXNG later.

Modes: "always" → search unconditionally; "auto" → cheap regex heuristic,
then (if inconclusive) the spec stage's needs_web_search flag decides.
Results are summarized with citations and treated as untrusted reference data.
"""
import asyncio
import logging
from typing import Protocol

from ..config import settings
from ..llm import client, prompts

log = logging.getLogger(__name__)


class SearchProvider(Protocol):
    async def search(self, query: str) -> list[dict]:
        """Return [{title, url, content}] results."""


class TavilyProvider:
    """Tavily search that fails over across all configured keys (see backend/tavily_keys.py)."""

    async def search(self, query: str) -> list[dict]:
        from ...tavily_keys import classify_error, park, usable_keys
        from tavily import TavilyClient

        # tavily-python is sync; run in a thread.
        def _run():
            last: Exception | None = None
            for key in usable_keys():
                try:
                    resp = TavilyClient(api_key=key).search(query, max_results=4, include_answer=False)
                    return [
                        {"title": r["title"], "url": r["url"], "content": r.get("content", "")}
                        for r in resp.get("results", [])
                    ]
                except Exception as e:
                    last = e
                    kind = classify_error(str(e))
                    if kind is None:
                        raise
                    park(key, kind)
            raise last or RuntimeError("no usable Tavily API key")
        return await asyncio.to_thread(_run)


# SearXNG swap for production/local: implement SearchProvider against a
# self-hosted SearXNG JSON endpoint and return it from get_provider().
def get_provider() -> SearchProvider | None:
    from ...tavily_keys import available as keys_available
    return TavilyProvider() if keys_available() else None


def available() -> bool:
    return get_provider() is not None


async def gather_web_context(teacher_prompt: str) -> str:
    """Formulate queries, search, and produce a cited context block."""
    provider = get_provider()
    if provider is None:
        return ""
    try:
        q = await client.complete_json(
            [{"role": "user", "content": prompts.search_queries_prompt(teacher_prompt)}],
            model=settings.llm_small_model,
            max_tokens=200,
            temperature=0.2,
        )
        queries = q.get("queries", [])[:3]
        results_nested = await asyncio.gather(
            *[provider.search(query) for query in queries], return_exceptions=True
        )
        seen_urls: set[str] = set()
        blocks: list[str] = []
        for res in results_nested:
            if isinstance(res, Exception):
                continue
            for r in res:
                if r["url"] in seen_urls:
                    continue
                seen_urls.add(r["url"])
                blocks.append(f"[{r['title']}]({r['url']})\n{r['content'][:1200]}")
        if not blocks:
            return ""
        return "\n\n".join(blocks[:8])
    except Exception as e:  # web context is optional — never fail the run over it
        log.warning("web search failed: %s", e)
        return ""
