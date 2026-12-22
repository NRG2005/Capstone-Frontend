"""Global course digest: single cheap-model call over sampled excerpts.

The digest is deliberately coarse — it gives the generator whole-document
context (topics, concepts, examples), while precision comes from sqlite-vec
retrieval at generation time. Sampling evenly across the document keeps the
call inside free-tier token-per-minute budgets even for 100+ page uploads.
"""
from ..config import settings
from ..llm import client

_DIGEST_PROMPT = """These are excerpts sampled evenly from a course document
({n_chunks} sections total). Produce a structured "course digest" (<=400 words)
with sections: Topics, Key Concepts, Examples Used in Class.

{excerpts}"""

_MAX_INPUT_CHARS = 16000  # ~4k tokens — fits free-tier TPM in one call


async def build_digest(chunks: list[str]) -> str:
    if not chunks:
        return ""
    per_chunk = max(400, _MAX_INPUT_CHARS // min(len(chunks), 40))
    # Evenly sample up to 40 chunks, head of each. Ceil the stride so the
    # sample spans the whole document (floor would take the first 40 only).
    step = -(-len(chunks) // 40)
    sampled = [c[:per_chunk] for c in chunks[::step]][:40]
    excerpts = "\n\n---\n\n".join(sampled)[:_MAX_INPUT_CHARS]
    return (await client.complete(
        [{"role": "user", "content": _DIGEST_PROMPT.format(
            n_chunks=len(chunks), excerpts=excerpts)}],
        model=settings.llm_small_model,
        max_tokens=700,
        temperature=0.2,
        throttled=True,
    )).strip()
