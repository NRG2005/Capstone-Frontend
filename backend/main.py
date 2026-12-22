"""The lecture platform — one FastAPI application for every module.

    /api/chat, /api/score, ...        course chatbot (text)                   backend/chatbot
    /ws/voice                         chatbot voice agent (WebSocket)         backend/chatbot/voice_ws.py
    /api/voice/*                      teacher voice: status, STT, TTS         backend/voice
    /api/rag/*, /api/upload, ...      course knowledge base (Supabase)        backend/rag
    /api/save-mcq-responses, ...      quiz responses                          backend/mcq
    /api/av/*                         AV summary generator                    backend/av_summary
    /api/assignment-generator/*       assignment generator                    backend/assignments
    /api/summarizer/*                 lecture summarizer (GPU)                backend/summarizer
    /uploads/<file>                   course files for the notes/slides viewers
    /                                 the portal (frontend/dist) when it has been built

Run from the repository root:   uvicorn backend.main:app --port 8000
"""
from __future__ import annotations

import asyncio
import logging
import os
import threading

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from . import settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)-7s %(name)s: %(message)s")
logger = logging.getLogger("platform")

from .assignments.router import router as assignments_router          # noqa: E402
from .assignments.llm.client import LLMError                           # noqa: E402
from .av_summary.router import router as av_router                     # noqa: E402
from .chatbot.router import health_info as chatbot_health, router as chatbot_router  # noqa: E402
from .chatbot.voice_ws import router as voice_ws_router                # noqa: E402
from .mcq.router import router as mcq_router                           # noqa: E402
from .rag.router import files_router, router as rag_router             # noqa: E402
from .summarizer.router import router as summarizer_router             # noqa: E402
from .voice.router import router as voice_router                      # noqa: E402

app = FastAPI(title="Lecture Platform API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()],
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"],
)

api = APIRouter(prefix="/api")
api.include_router(chatbot_router)
api.include_router(mcq_router)
api.include_router(rag_router)
api.include_router(voice_router)
api.include_router(av_router, prefix="/av")
api.include_router(assignments_router, prefix="/assignment-generator")
api.include_router(summarizer_router)


@api.get("/health")
def health():
    from .voice import synth
    voice = synth.status()
    return {
        "status": "healthy",
        **chatbot_health(),
        "modules": {
            "chatbot": "ok", "voice_agent": "ok", "av_summary": "ok", "assignment_generator": "ok",
            "lecture_summarizer": "ok", "knowledge_base": "ok",
        },
        "voice": {"backend": voice["active_backend"], "teacher_model_found": voice["teacher"]["files_present"],
                  "teacher_loaded": voice["teacher"]["loaded"], "device": voice["teacher"]["device"]},
    }


app.include_router(api)
app.include_router(voice_ws_router)
app.include_router(files_router)


@app.exception_handler(LLMError)
async def _llm_error(_req: Request, exc: LLMError):
    # Non-streaming assignment endpoints surface LLM failures as 502 + detail.
    return JSONResponse(status_code=502, content={"detail": str(exc)})


# ───────────────────────────── startup ─────────────────────────────

async def _sweep_loop():
    from .av_summary.sessions import store
    while True:
        await asyncio.sleep(1800)
        n = store.sweep_stale()
        if n:
            logger.info("Swept %d stale AV session(s)", n)


@app.on_event("startup")
async def _startup() -> None:
    from .assignments.db import init_db
    init_db()
    asyncio.create_task(_sweep_loop())

    def _warm():
        # Build the chatbot graph and the assignment embedder off the request path.
        try:
            from .chatbot.service import chatbot
            chatbot.ensure_ready()
        except Exception as e:
            logger.warning("chatbot warm-up failed: %s", e)
        try:
            from .chatbot.voice_ws import _warm_teacher_voice
            _warm_teacher_voice()   # load the teacher model now, so the first spoken reply is not 30 s late
        except Exception as e:
            logger.warning("teacher voice warm-up failed: %s", e)
        try:
            from .assignments.services.retrieval import _embedder
            _embedder()
        except Exception as e:
            logger.warning("assignment embedder warm-up failed: %s", e)
    threading.Thread(target=_warm, daemon=True).start()
    logger.info("Lecture platform API ready")


# ───────────────────────────── portal (production build) ─────────────────────────────

_DIST = settings.FRONTEND_DIST
if _DIST.is_dir():
    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str):
        if path.startswith(("api/", "ws/")):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        candidate = (_DIST / path).resolve()
        if path and str(candidate).startswith(str(_DIST.resolve())) and candidate.is_file():
            return FileResponse(candidate)
        pub = (settings.FRONTEND_PUBLIC / path).resolve()   # videos/PDFs shipped in frontend/public
        if path and str(pub).startswith(str(settings.FRONTEND_PUBLIC.resolve())) and pub.is_file():
            return FileResponse(pub)
        return FileResponse(_DIST / "index.html")
else:
    @app.get("/", include_in_schema=False)
    async def root():
        return {"service": "Lecture Platform API", "docs": "/docs", "portal": "run `npm run dev` in frontend/ (http://localhost:5173)"}
