"""Course knowledge-base API: query, upload (PDF/DOCX/PPTX/TXT), course stats, file serving."""
from __future__ import annotations

import logging
import os
import shutil
import tempfile
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from ..settings import FRONTEND_PUBLIC, UPLOADS_DIR
from .service import get_rag_service

logger = logging.getLogger(__name__)
router = APIRouter(tags=["knowledge-base"])

_supabase = None


def rag():
    """Lazily created RAG service (loads the embedding model on first use)."""
    return get_rag_service()


def supabase():
    global _supabase
    if _supabase is None:
        url, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_KEY")
        if url and key:
            from supabase import create_client
            _supabase = create_client(url, key)
    return _supabase


def extract_text(file_path: str) -> str:
    """Extract text from a supported upload."""
    ext = Path(file_path).suffix.lower()
    if ext == ".pdf":
        import PyPDF2
        with open(file_path, "rb") as fh:
            return "".join((p.extract_text() or "") for p in PyPDF2.PdfReader(fh).pages)
    if ext == ".docx":
        from docx import Document
        return "\n".join(p.text for p in Document(file_path).paragraphs)
    if ext == ".pptx":
        from pptx import Presentation
        parts = []
        for n, slide in enumerate(Presentation(file_path).slides, 1):
            parts.append(f"\n--- Slide {n} ---\n")
            parts.extend(sh.text for sh in slide.shapes if hasattr(sh, "text") and sh.text)
        return "\n".join(parts)
    if ext == ".txt":
        return Path(file_path).read_text(encoding="utf-8", errors="ignore")
    raise ValueError(f"Unsupported file format: {ext}")


class QueryRequest(BaseModel):
    course_id: str
    query: str
    k: int = 5
    doc_types: Optional[List[str]] = None
    min_similarity: float = 0.0


class AddDocumentRequest(BaseModel):
    course_id: str
    doc_type: str
    content: str
    title: Optional[str] = None
    uploaded_by: str = "system"


@router.get("/rag/health")
def rag_health():
    return {"status": "healthy", "supabase": "connected" if supabase() else "not configured"}


@router.post("/rag/query")
def query_rag(req: QueryRequest):
    try:
        return rag().query(course_id=req.course_id, query_text=req.query, k=req.k,
                           doc_types=req.doc_types, min_similarity=req.min_similarity)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/rag/add_document")
def add_document(req: AddDocumentRequest):
    try:
        return rag().add_document(course_id=req.course_id, doc_type=req.doc_type, content=req.content,
                                  title=req.title, uploaded_by=req.uploaded_by)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/courses")
def get_courses():
    try:
        return {"courses": rag().get_courses()}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/courses/{course_id}")
def get_course_stats(course_id: str):
    try:
        return rag().get_course_stats(course_id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    course_id: str = Form(...),
    user_id: str = Form(...),
    doc_type: str = Form("user_upload"),
    topic: Optional[str] = Form(None),
    title: Optional[str] = Form(None),
):
    """Index a document into the course knowledge base and keep a copy for the in-portal viewers."""
    tmp_dir = tempfile.mkdtemp()
    safe_name = Path(file.filename or "upload").name
    tmp_path = os.path.join(tmp_dir, safe_name)
    try:
        with open(tmp_path, "wb") as fh:
            fh.write(await file.read())
        text = extract_text(tmp_path)
        if not text.strip():
            raise HTTPException(status_code=400, detail="No text content found in document")

        result = rag().add_document(course_id=course_id, doc_type=doc_type, content=text,
                                    title=title or safe_name, uploaded_by=user_id)
        if result.get("status") != "success":
            raise HTTPException(status_code=400, detail=f"Upload failed: {result.get('error', 'Unknown error')}")

        UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
        shutil.copy2(tmp_path, UPLOADS_DIR / safe_name)

        sb = supabase()
        if sb:
            try:
                row = {"user_id": user_id, "course_id": course_id, "doc_type": doc_type,
                       "file_name": safe_name, "status": "success"}
                if topic:
                    row["topic"] = topic
                sb.table("user_uploads").insert(row).execute()
            except Exception as e:  # bookkeeping only
                logger.warning("user_uploads insert failed: %s", e)

        chunks = result.get("chunks_created", 0)
        return {"status": "success", "message": "Document uploaded and indexed successfully",
                "file_name": safe_name, "course_id": course_id, "doc_type": doc_type, "topic": topic,
                "total_chunks": chunks, "successful_uploads": chunks, "failed_uploads": 0}
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("upload failed")
        raise HTTPException(status_code=500, detail=f"Upload error: {e}")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


@router.get("/uploads/{user_id}")
def get_user_uploads(user_id: str):
    sb = supabase()
    if not sb:
        return {"uploads": [], "message": "Supabase not configured"}
    try:
        res = sb.table("user_uploads").select("*").eq("user_id", user_id).order("uploaded_at", desc=True).limit(50).execute()
        return {"uploads": res.data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/stats")
def get_system_stats():
    try:
        courses = rag().get_courses()
        chunks = docs = 0
        for c in courses:
            st = rag().get_course_stats(c["course_id"])
            chunks += st["total_chunks"]
            docs += len(st["document_types"])
        return {"courses": len(courses), "total_documents": docs, "total_chunks": chunks,
                "supabase_connected": supabase() is not None}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── files for the in-portal notes / slides viewers ───────────────────────────
# Mounted at the app root as /uploads/<name> (see backend/main.py): uploaded files
# first, then the course files shipped in frontend/public.
files_router = APIRouter()


@files_router.get("/uploads/{file_path:path}")
def serve_course_file(file_path: str):
    for base in (UPLOADS_DIR, FRONTEND_PUBLIC):
        full = (base / file_path).resolve()
        if str(full).startswith(str(base.resolve())) and full.is_file():
            return FileResponse(full, headers={"Content-Disposition": "inline"})
    raise HTTPException(status_code=404, detail="File not found")
