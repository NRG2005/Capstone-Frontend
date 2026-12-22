"""Document upload: cap checks → parse → chunk+embed → digest (cached)."""
import logging
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ..config import UPLOAD_DIR, settings
from ..db import get_db
from ..llm.client import LLMError
from ..models import UploadedDoc
from ..schemas import UploadResponse
from ..services import digest as digest_svc
from ..services import docparse, retrieval

log = logging.getLogger(__name__)

router = APIRouter(prefix="/uploads", tags=["uploads"])


@router.post("", response_model=UploadResponse)
async def upload_document(file: UploadFile, db: Session = Depends(get_db)):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in docparse.SUPPORTED_EXTS:
        raise HTTPException(400, f"Unsupported file type '{ext}'. "
                                 f"Supported: {', '.join(sorted(docparse.SUPPORTED_EXTS))}")

    data = await file.read()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"File too large (max {settings.max_upload_mb} MB).")

    stored = UPLOAD_DIR / f"{uuid.uuid4().hex}{ext}"
    stored.write_bytes(data)

    try:
        text, n_pages = docparse.parse_document(stored)
    except docparse.ParseError as e:
        stored.unlink(missing_ok=True)
        raise HTTPException(400, str(e))
    if n_pages > settings.max_doc_pages:
        stored.unlink(missing_ok=True)
        raise HTTPException(413, f"Document too long ({n_pages} pages; max {settings.max_doc_pages}).")
    if not text.strip():
        stored.unlink(missing_ok=True)
        raise HTTPException(400, "No extractable text found in the document.")

    doc = UploadedDoc(filename=file.filename or stored.name,
                      stored_path=str(stored), n_pages=n_pages)
    db.add(doc)
    db.commit()

    # Index chunks into sqlite-vec + build the cached global digest.
    chunks = retrieval.chunk_text(text)
    retrieval.index_document(db, doc, chunks)
    try:
        doc.digest = await digest_svc.build_digest(chunks)
    except LLMError as e:
        # The digest is a nice-to-have overview; chunks are already indexed
        # and retrieval works without it — don't fail the whole upload.
        log.warning("digest build failed for %s: %s", doc.filename, e)
    db.commit()

    return UploadResponse(id=doc.id, filename=doc.filename, n_pages=n_pages)
