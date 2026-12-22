"""Chatbot REST API (paths unchanged from the original Flask service: /api/chat, /api/score, ...)."""
from __future__ import annotations

import logging
import re

from fastapi import APIRouter, HTTPException, Request
from langchain_core.messages import HumanMessage

from .service import MCQ_FILE, chatbot

logger = logging.getLogger(__name__)
router = APIRouter(tags=["chatbot"])

COMMANDS = ["/tr", "/tb", "/ws", "/TR", "/TB", "/WS"]


def build_input_state(message: str, *, is_greeting=False, is_score_eval=False, flags=None, is_voice=False,
                      strict=False) -> dict:
    """Every key is set on every turn: the checkpointer keeps the previous turn's value for any key left out."""
    flags = flags or {}
    return {
        "messages": [HumanMessage(content=message)],
        "mcq_context": chatbot.mcq_context,
        "mcq_data": chatbot.mcq_data,
        "score_info": chatbot.score_info,
        "needs_search": flags.get("ws", False),
        "is_greeting": is_greeting,
        "is_score_eval": is_score_eval,
        "use_transcript": flags.get("tr", False),
        "use_textbook": flags.get("tb", False),
        "rag_context": "",
        "enhanced_query": "",
        "used_web_search": False,
        "rag_quality_info": "",
        "is_voice": is_voice,
        "strict_sources": strict,
        "sources_used": [],
    }


SOURCE_KEYS = ("tr", "tb", "ws")


def parse_sources(raw) -> dict | None:
    """The UI's source switches, or None when the client did not send any."""
    return {k: bool(raw.get(k)) for k in SOURCE_KEYS} if isinstance(raw, dict) else None


@router.post("/chat")
async def chat(request: Request):
    if not chatbot.ensure_ready():
        raise HTTPException(status_code=500, detail="Chatbot not initialized")
    data = await request.json()
    user_message = (data.get("message") or "").strip()
    session_id = data.get("session_id") or data.get("thread_id") or "default"
    if not user_message:
        raise HTTPException(status_code=400, detail="No message provided")

    if user_message == "__GREETING__":
        message, kwargs = user_message, {"is_greeting": True}
    elif user_message == "__SCORE_EVAL__":
        message, kwargs = user_message, {"is_score_eval": True}
    else:
        low = user_message.lower()
        typed = {k: bool(re.search(rf"/{k}(?![a-z0-9])", low)) for k in SOURCE_KEYS}
        switches = parse_sources(data.get("sources"))
        flags = {k: typed[k] or bool(switches and switches[k]) for k in SOURCE_KEYS}
        message = user_message
        for cmd in COMMANDS:
            message = message.replace(cmd, "").strip()
        kwargs = {"flags": flags, "strict": switches is not None}
        logger.info("chat: %r flags=%s", message[:80], flags)

    from starlette.concurrency import run_in_threadpool
    try:
        result = await run_in_threadpool(
            chatbot.graph.invoke, build_input_state(message, **kwargs), {"configurable": {"thread_id": session_id}})
    except Exception as e:
        logger.exception("chat failed")
        raise HTTPException(status_code=500, detail=str(e))
    return {"response": result["messages"][-1].content, "session_id": session_id, "score_info": chatbot.score_info,
            "sources_used": result.get("sources_used") or []}


@router.post("/reload-mcq")
def reload_mcq():
    if chatbot.reload():
        return {"success": True, "message": "MCQ data reloaded", "score_info": chatbot.score_info}
    raise HTTPException(status_code=500, detail="Failed to reload MCQ data")


@router.get("/score")
def get_score():
    if not chatbot.score_info and not chatbot.ensure_ready():
        raise HTTPException(status_code=500, detail="Chatbot not initialized")
    return chatbot.score_info


@router.post("/reset-session")
async def reset_session(request: Request):
    data = await request.json()
    session_id = data.get("session_id", "default")
    try:  # conversation memory lives in the LangGraph checkpointer, keyed by thread_id
        chatbot.graph.checkpointer.delete_thread(session_id)
    except Exception:
        pass
    return {"success": True, "message": f"Session {session_id} reset"}


def health_info() -> dict:
    rag = {}
    if chatbot.rag_client:
        try:
            rag = chatbot.rag_client.get_health()
        except Exception as e:
            rag = {"status": "unknown", "error": str(e)}
    return {"chatbot_initialized": chatbot.ready, "mcq_file": str(MCQ_FILE.name),
            "mcq_exists": MCQ_FILE.exists(), "rag_api": rag}
