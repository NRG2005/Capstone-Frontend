"""Chunking + local embeddings (fastembed/BGE-small) + sqlite-vec search.

Embeddings run fully locally on CPU (ONNX) — no external calls, matching
the local-hosting endgame. Vectors live in the same app.db as everything else.
"""
import re

from sqlalchemy.orm import Session

from ..config import settings
from ..db import vec_search, vec_upsert
from ..models import DocChunk, UploadedDoc

_model = None


def _embedder():
    global _model
    if _model is None:
        from fastembed import TextEmbedding

        _model = TextEmbedding(model_name=settings.embedding_model)
    return _model


def _approx_tokens(text: str) -> int:
    return max(1, len(text) // 4)  # ~4 chars/token heuristic


def chunk_text(text: str) -> list[str]:
    """Paragraph-aware chunking to ~chunk_tokens with overlap."""
    paras = [p.strip() for p in re.split(r"\n{2,}", text) if p.strip()]
    chunks: list[str] = []
    current: list[str] = []
    size = 0
    for p in paras:
        p_tok = _approx_tokens(p)
        if size + p_tok > settings.chunk_tokens and current:
            chunks.append("\n\n".join(current))
            # overlap: carry the tail paragraph(s) forward
            tail: list[str] = []
            tail_size = 0
            for q in reversed(current):
                tail_size += _approx_tokens(q)
                tail.insert(0, q)
                if tail_size >= settings.chunk_overlap_tokens:
                    break
            current, size = tail, tail_size
        current.append(p)
        size += p_tok
    if current:
        chunks.append("\n\n".join(current))
    return chunks


def index_document(db: Session, doc: UploadedDoc, chunks: list[str]) -> int:
    """Embed and store pre-chunked document content. Returns chunk count."""
    if not chunks:
        return 0
    embeddings = list(_embedder().embed(chunks))
    for seq, (content, emb) in enumerate(zip(chunks, embeddings)):
        row = DocChunk(doc_id=doc.id, seq=seq, content=content)
        db.add(row)
        db.flush()  # assign row.id
        vec_upsert(db, row.id, emb.tolist())
    db.commit()
    return len(chunks)


def retrieve(db: Session, query: str, doc_ids: list[int], top_k: int | None = None) -> list[str]:
    """Top-k chunks for a query, restricted to the given documents."""
    if not doc_ids:
        return []
    top_k = top_k or settings.retrieval_top_k
    q_emb = list(_embedder().embed([query]))[0].tolist()
    # Over-fetch then filter by doc ownership (vec table has no metadata cols).
    hits = vec_search(db, q_emb, top_k * 4)
    if not hits:
        return []
    ids = [cid for cid, _ in hits]
    rows = (
        db.query(DocChunk)
        .filter(DocChunk.id.in_(ids), DocChunk.doc_id.in_(doc_ids))
        .all()
    )
    by_id = {r.id: r for r in rows}
    ordered = [by_id[cid] for cid, _ in hits if cid in by_id]
    return [r.content for r in ordered[:top_k]]
