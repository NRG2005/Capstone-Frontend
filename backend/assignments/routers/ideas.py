"""Assignment idea brainstorming endpoint."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..db import get_db
from ..llm import client, pipeline, prompts
from ..models import UploadedDoc
from ..schemas import IdeaCard, IdeasRequest, IdeasResponse
from ..services import retrieval, websearch

router = APIRouter(prefix="/ideas", tags=["ideas"])


@router.post("", response_model=IdeasResponse)
async def brainstorm(req: IdeasRequest, db: Session = Depends(get_db)):
    digest = ""
    chunks: list[str] = []
    if req.doc_ids:
        docs = db.query(UploadedDoc).filter(UploadedDoc.id.in_(req.doc_ids)).all()
        digest = "\n\n".join(d.digest for d in docs if d.digest)
        chunks = retrieval.retrieve(db, req.prompt, req.doc_ids, top_k=5)

    used_web = False
    web_ctx = ""
    if websearch.available() and (
        req.web_search == "always" or pipeline.needs_web_heuristic(req.prompt)
    ):
        web_ctx = await websearch.gather_web_context(req.prompt)
        used_web = bool(web_ctx)

    # The 6-card JSON response needs max_tokens=6000, and Groq's free-tier TPM
    # caps a request (input + max_tokens) at 8000 — keep references tight.
    ref_block = pipeline._reference_block(
        pipeline.PipelineState(digest=digest, retrieved_chunks=chunks,
                               web_context=web_ctx),
        budget_tokens=1200,
    )

    # Reasoning tokens count toward max_tokens even when hidden — give the
    # 6-card JSON payload extra headroom so it never truncates mid-object.
    data = await client.complete_json(
        [
            {"role": "system", "content": prompts.system_base()},
            {"role": "user", "content": prompts.ideas_prompt(req.prompt, req.difficulty, ref_block)},
        ],
        max_tokens=6000,
    )
    ideas = [IdeaCard(**i) for i in data.get("ideas", [])]
    return IdeasResponse(ideas=ideas, used_web_search=used_web)
