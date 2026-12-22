"""Assignment endpoints: generate (SSE), refine (SSE), list/get/export.

SSE protocol (event: data JSON):
  {"type":"stage","stage":"planning|searching|drafting|reviewing|solving|notebook"}
  {"type":"token","data":"...delta..."}          # final assignment text only
  {"type":"done","assignment_id":N,"version_no":N,"solution_md":"...","has_notebook":bool}
  {"type":"error","data":"human-readable message"}
"""
import json
import re

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response, StreamingResponse
from sqlalchemy.orm import Session

from ..db import SessionLocal, get_db
from ..llm import pipeline
from ..models import Assignment, AssignmentVersion, ChatMessage, UploadedDoc
from ..schemas import (
    AssignmentDetail, AssignmentOut, GenerateRequest, MessageOut,
    RefineRequest, VersionOut,
)
from ..services import export as export_svc
from ..services import retrieval, websearch

router = APIRouter(prefix="/assignments", tags=["assignments"])


def _sse(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


def _title_from_md(md: str, fallback: str) -> str:
    for line in md.splitlines():
        if line.startswith("title:"):
            return line.split(":", 1)[1].strip() or fallback
        if line.startswith("# "):
            return line[2:].strip() or fallback
    return fallback


async def _prepare_context(db: Session, state: pipeline.PipelineState):
    """Doc digest + retrieval + web search decision. Yields SSE strings."""
    if state.doc_ids:
        docs = db.query(UploadedDoc).filter(UploadedDoc.id.in_(state.doc_ids)).all()
        state.digest = "\n\n".join(d.digest for d in docs if d.digest)
        query = state.teacher_prompt
        if state.recent_requests:
            query += "\n" + state.recent_requests[-1]
        state.retrieved_chunks = retrieval.retrieve(db, query, state.doc_ids)

    # Web search: always | auto (heuristic → spec flag). On refinement the
    # latest change request carries the freshest cues ("use current prices").
    heuristic_text = state.teacher_prompt
    if state.recent_requests:
        heuristic_text += "\n" + state.recent_requests[-1]
    do_search = False
    if websearch.available():
        if state.web_search_mode == "always":
            do_search = True
        elif pipeline.needs_web_heuristic(heuristic_text):
            do_search = True
        elif not state.spec:
            # Piggyback the decision on the spec stage (no extra round-trip).
            yield _sse({"type": "stage", "stage": "planning"})
            await pipeline.run_spec_stage(state, decide_web=True)
            do_search = bool(state.spec.get("needs_web_search"))
    if do_search:
        yield _sse({"type": "stage", "stage": "searching"})
        state.web_context = await websearch.gather_web_context(state.teacher_prompt)
        state.used_web_search = bool(state.web_context)
        if state.spec and state.web_context:
            # Re-run spec with web context so the plan can use it.
            await pipeline.run_spec_stage(state, decide_web=False)


def _save_version(db: Session, assignment: Assignment, state: pipeline.PipelineState) -> AssignmentVersion:
    version_no = len(assignment.versions) + 1
    v = AssignmentVersion(
        assignment_id=assignment.id,
        version_no=version_no,
        assignment_md=state.assignment_md,
        solution_md=state.solution_md,
        notebook_json=state.notebook_json,
        pipeline_state=state.to_json(),
    )
    db.add(v)
    assignment.title = _title_from_md(state.assignment_md, assignment.title)
    db.commit()
    return v


@router.post("/generate")
async def generate(req: GenerateRequest):
    async def event_stream():
        db = SessionLocal()
        try:
            state = pipeline.PipelineState(
                teacher_prompt=req.prompt,
                difficulty=req.difficulty,
                llm_allowed=req.llm_allowed,
                web_search_mode=req.web_search,
                doc_ids=req.doc_ids,
            )
            async for frame in _prepare_context(db, state):
                yield frame

            failed = False
            async for ev in pipeline.generate(state):
                if ev.type == "stage":
                    yield _sse({"type": "stage", "stage": ev.stage})
                elif ev.type == "token":
                    yield _sse({"type": "token", "data": ev.data})
                elif ev.type == "error":
                    failed = True
                    yield _sse({"type": "error", "data": ev.data})
                elif ev.type == "done":
                    assignment = Assignment(
                        prompt=req.prompt, difficulty=req.difficulty,
                        llm_allowed=req.llm_allowed, web_search=req.web_search,
                    )
                    db.add(assignment)
                    db.commit()
                    if req.doc_ids:
                        db.query(UploadedDoc).filter(
                            UploadedDoc.id.in_(req.doc_ids)
                        ).update({"assignment_id": assignment.id})
                        db.commit()
                    v = _save_version(db, assignment, state)
                    yield _sse({
                        "type": "done", "assignment_id": assignment.id,
                        "version_no": v.version_no, "solution_md": v.solution_md,
                        "has_notebook": v.notebook_json is not None,
                        "used_web_search": state.used_web_search,
                    })
            if failed:
                return
        except Exception as e:
            yield _sse({"type": "error", "data": f"Server error: {e}"})
        finally:
            db.close()

    return StreamingResponse(event_stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.post("/{assignment_id}/refine")
async def refine(assignment_id: int, req: RefineRequest):
    async def event_stream():
        db = SessionLocal()
        try:
            assignment = db.get(Assignment, assignment_id)
            if not assignment or not assignment.versions:
                yield _sse({"type": "error", "data": "Assignment not found."})
                return
            latest = assignment.versions[-1]

            state = pipeline.PipelineState.from_json(latest.pipeline_state or {})
            state.teacher_prompt = assignment.prompt
            state.difficulty = assignment.difficulty
            state.llm_allowed = assignment.llm_allowed
            state.prior_draft = latest.assignment_md
            # Web context and its usage flag are per-run; the digest persists.
            state.web_context = ""
            state.used_web_search = False

            db.add(ChatMessage(assignment_id=assignment.id, role="teacher",
                               content=req.message))
            db.commit()

            yield _sse({"type": "stage", "stage": "planning"})
            state = await pipeline.update_history(state, req.message)

            async for frame in _prepare_context(db, state):
                yield frame

            failed = False
            async for ev in pipeline.generate(state):
                if ev.type == "stage":
                    yield _sse({"type": "stage", "stage": ev.stage})
                elif ev.type == "token":
                    yield _sse({"type": "token", "data": ev.data})
                elif ev.type == "error":
                    failed = True
                    yield _sse({"type": "error", "data": ev.data})
                elif ev.type == "done":
                    v = _save_version(db, assignment, state)
                    yield _sse({
                        "type": "done", "assignment_id": assignment.id,
                        "version_no": v.version_no, "solution_md": v.solution_md,
                        "has_notebook": v.notebook_json is not None,
                        "used_web_search": state.used_web_search,
                    })
            if failed:
                return
        except Exception as e:
            yield _sse({"type": "error", "data": f"Server error: {e}"})
        finally:
            db.close()

    return StreamingResponse(event_stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.get("", response_model=list[AssignmentOut])
def list_assignments(db: Session = Depends(get_db)):
    return db.query(Assignment).order_by(Assignment.created_at.desc()).all()


@router.get("/meta/export-formats")
def export_formats():
    formats = ["md", "docx", "ipynb"]
    if export_svc.pdf_available():
        formats.insert(1, "pdf")
    return {"formats": formats, "web_search_available": websearch.available()}


@router.get("/{assignment_id}", response_model=AssignmentDetail)
def get_assignment(assignment_id: int, db: Session = Depends(get_db)):
    a = db.get(Assignment, assignment_id)
    if not a:
        raise HTTPException(404, "Assignment not found")
    return AssignmentDetail(
        id=a.id, title=a.title, prompt=a.prompt, difficulty=a.difficulty,
        llm_allowed=a.llm_allowed, created_at=a.created_at,
        versions=[
            VersionOut(
                id=v.id, version_no=v.version_no,
                assignment_md=v.assignment_md, solution_md=v.solution_md,
                has_notebook=v.notebook_json is not None, created_at=v.created_at,
            )
            for v in a.versions
        ],
        messages=[MessageOut.model_validate(m) for m in a.messages],
    )


@router.get("/{assignment_id}/export")
def export_assignment(
    assignment_id: int,
    fmt: str = "md",
    which: str = "assignment",  # assignment | solution
    version: int | None = None,
    db: Session = Depends(get_db),
):
    a = db.get(Assignment, assignment_id)
    if not a or not a.versions:
        raise HTTPException(404, "Assignment not found")
    v = next((x for x in a.versions if x.version_no == version), a.versions[-1])
    md = v.solution_md if which == "solution" else v.assignment_md
    # Titles are LLM-generated free text — keep the filename header-safe.
    safe_title = re.sub(r"[^A-Za-z0-9_-]+", "_", a.title[:60]).strip("_") or "assignment"
    stem = f"{safe_title}_{which}_v{v.version_no}"

    if fmt == "md":
        return Response(export_svc.unwrap_fence(md), media_type="text/markdown", headers={
            "Content-Disposition": f'attachment; filename="{stem}.md"'})
    if fmt == "pdf":
        if not export_svc.pdf_available():
            raise HTTPException(501, "PDF export unavailable (missing system Pango libs).")
        return Response(export_svc.to_pdf(md), media_type="application/pdf", headers={
            "Content-Disposition": f'attachment; filename="{stem}.pdf"'})
    if fmt == "docx":
        return Response(
            export_svc.to_docx(md),
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="{stem}.docx"'})
    if fmt == "ipynb":
        if not v.notebook_json:
            raise HTTPException(404, "This version has no notebook artifact.")
        return Response(v.notebook_json, media_type="application/x-ipynb+json", headers={
            "Content-Disposition": f'attachment; filename="{stem}.ipynb"'})
    raise HTTPException(400, f"Unknown format '{fmt}'")
