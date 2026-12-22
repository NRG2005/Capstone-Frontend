"""
Continuous voice agent over a WebSocket (``/ws/voice``).

Browser mic (streamed PCM16 @16 kHz) -> server-side VAD (automatic turn detection)
-> Whisper -> the same LangGraph chatbot as the text chat, consumed as a live token stream
-> sentence-chunked speech **in the teacher's voice**, sent back as each sentence is ready.

Barge-in: an ``interrupt`` message from the client bumps the turn id, which abandons the
in-flight reply and tells the browser to drop queued audio.
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
import threading
import time
from collections import Counter, deque

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from langchain_core.messages import AIMessage, AIMessageChunk

from ..voice import config as VC
from ..voice import synth
from ..voice.stt import get_transcriber
from ..voice.teacher import get_teacher_voice
from ..voice.vad import VADProcessor
from .playout import SmoothPlayout
from .router import build_input_state, parse_sources
from .service import chatbot

logger = logging.getLogger(__name__)
router = APIRouter()

SENTENCE_END_RE = re.compile(r"(?<!\d)[.!?](?:\s|$)|\n+")
MARKDOWN_STRIP_RE = re.compile(r"[*_#`~]")


def _is_likely_hallucination(text: str) -> bool:
    """Whisper hallucinates short phrases repeated over silence/noise ("Music Music Music ...")."""
    words = [w.strip(".,!?").lower() for w in text.strip().split()]
    if len(words) < 4:
        return False
    most = max(Counter(words).values())
    return most >= 3 and most / len(words) >= 0.5


def _clean_for_tts(text: str) -> str:
    text = MARKDOWN_STRIP_RE.sub("", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    return text.strip()


def _warm_teacher_voice():
    """Load the teacher model in the background so the first spoken reply does not pay the load time."""
    if VC.TTS_BACKEND != "teacher":
        return
    tv = get_teacher_voice()
    if tv.files_present and not tv.loaded and not tv.load_error:
        def _load():
            try:
                tv.load()
            except Exception as e:  # reported through /api/voice/status
                logger.warning("teacher voice warm-up failed: %s", e)
        threading.Thread(target=_load, daemon=True).start()


@router.websocket("/ws/voice")
async def voice_ws(ws: WebSocket, session_id: str = "default"):
    await ws.accept()
    loop = asyncio.get_running_loop()

    transcriber = await loop.run_in_executor(None, get_transcriber)
    if transcriber is None:
        await ws.send_text(json.dumps({"type": "error",
                                       "message": "Server-side voice pipeline unavailable (speech recognition failed to load)."}))
        await ws.close()
        return
    synthesizer = synth.get_synthesizer()
    _warm_teacher_voice()

    send_lock = threading.Lock()
    turn_lock = threading.Lock()
    turn_state = {"id": 0, "sources": None}   # sources: the UI switches, sent by the browser
    assistant_speaking = threading.Event()

    def _send(coro_factory):
        with send_lock:
            try:
                asyncio.run_coroutine_threadsafe(coro_factory(), loop).result(timeout=30)
            except Exception:
                pass

    def send_text(payload: dict):
        _send(lambda: ws.send_text(json.dumps(payload)))

    def send_bytes(data: bytes):
        _send(lambda: ws.send_bytes(data))

    def speak_turn(my_turn: int, pending: deque, cv: threading.Condition, st: dict):
        """Synthesise queued sentences in order and send them; hold the first ones back until playback can't run dry."""
        plan = SmoothPlayout(VC.SMOOTH_MARGIN, max_wait_s=VC.SMOOTH_MAX_WAIT_S)
        held: list = []                       # (text, wav, seconds) synthesised but not yet sent
        released = not VC.SMOOTH_PLAYBACK
        t0 = None

        def alive() -> bool:
            return turn_state["id"] == my_turn and not st["abort"]

        def deliver(item):
            text, wav, _ = item
            send_text({"type": "reply_text_chunk", "text": text})
            assistant_speaking.set()          # only now is there audio to interrupt
            send_bytes(wav)

        while True:
            with cv:
                if held and not released and alive():
                    released = plan.ready(sum(h[2] for h in held), list(pending), st["done"],
                                          time.monotonic() - t0)
                    if released:
                        logger.info("voice: starting playback with %.1fs buffered (synthesis %.2fx real time)",
                                    sum(h[2] for h in held), plan.rtf / VC.SMOOTH_MARGIN)
                    to_send, held = (held, []) if released else ([], held)
                else:
                    to_send = []
            for item in to_send:
                if not alive():
                    return
                deliver(item)
            with cv:
                while not pending and not st["done"] and alive():
                    cv.wait(0.2)
                if not alive():
                    return
                if not pending:
                    break
                text = pending.popleft()
            if t0 is None:
                t0 = time.monotonic()
            started = time.monotonic()
            try:
                pcm, sr = synthesizer.synthesize(text, realtime=True)
            except Exception as e:
                logger.error("TTS error: %s", e)
                continue
            if not alive():
                return
            if not pcm:
                continue
            seconds = len(pcm) / 2 / sr
            plan.observe(text, seconds, time.monotonic() - started)
            item = (text, synth.wav_bytes(pcm, sr), seconds)
            if released:
                deliver(item)
            else:
                held.append(item)
                send_text({"type": "buffering", "buffered_s": round(sum(h[2] for h in held), 1)})

        # the reply is complete: whatever is still held back can play now
        for item in held:
            if not alive():
                return
            deliver(item)

    def run_turn(audio_np):
        try:
            text = (transcriber.transcribe(audio_np) or "").strip()
        except Exception as e:
            send_text({"type": "error", "message": f"Transcription failed: {e}"})
            return

        if not text or _is_likely_hallucination(text):
            # Noise blips must not claim a turn id, or they would cancel a real question.
            send_text({"type": "listening"})
            return

        with turn_lock:
            turn_state["id"] += 1
            my_turn = turn_state["id"]

        send_text({"type": "transcript", "text": text})
        if not chatbot.ensure_ready():
            send_text({"type": "error", "message": "Chatbot not initialized"})
            return
        send_text({"type": "reply_start"})

        # The language model streams ahead of the voice: sentences queue up here and a worker speaks them in order.
        pending: deque = deque()
        cv = threading.Condition()
        st = {"done": False, "abort": False}
        speaker = threading.Thread(target=speak_turn, args=(my_turn, pending, cv, st), daemon=True)
        speaker.start()

        def push(sentence: str):
            clean = _clean_for_tts(sentence)
            if clean:
                with cv:
                    pending.append(clean)
                    cv.notify_all()

        def finish(abort: bool = False):
            with cv:
                st["done"], st["abort"] = True, abort
                cv.notify_all()

        graph_config = {"configurable": {"thread_id": session_id}}
        sources = turn_state["sources"]
        sentence_buf, got_chunk, fallback_text = "", False, ""
        try:
            for msg_chunk, metadata in chatbot.graph.stream(
                    build_input_state(text, is_voice=True, flags=sources, strict=sources is not None),
                    graph_config, stream_mode="messages"):
                if turn_state["id"] != my_turn:
                    break
                if metadata.get("langgraph_node") not in ("respond", "search"):
                    continue
                if isinstance(msg_chunk, AIMessageChunk):
                    got_chunk = True
                    piece = msg_chunk.content or ""
                    if not piece:
                        continue
                    sentence_buf += piece
                    while True:
                        m = SENTENCE_END_RE.search(sentence_buf)
                        if not m:
                            break
                        sentence, sentence_buf = sentence_buf[:m.end()], sentence_buf[m.end():]
                        push(sentence)
                elif isinstance(msg_chunk, AIMessage):
                    # the Groq->Gemini failover is one blocking call that yields a whole message
                    fallback_text = msg_chunk.content or ""
        except Exception as e:
            finish(abort=True)
            send_text({"type": "error", "message": f"Response generation failed: {e}"})
            assistant_speaking.clear()
            return

        if turn_state["id"] == my_turn:
            if sentence_buf.strip():
                push(sentence_buf)
            elif not got_chunk and fallback_text.strip():
                rest = fallback_text
                while rest.strip():
                    m = SENTENCE_END_RE.search(rest)
                    cut = m.end() if m else len(rest)
                    push(rest[:cut])
                    rest = rest[cut:]
        finish()
        speaker.join()
        if turn_state["id"] == my_turn:
            used = chatbot.graph.get_state(graph_config).values.get("sources_used") or []
            send_text({"type": "reply_done", "sources_used": used})
        assistant_speaking.clear()

    def on_utterance(audio_np):
        threading.Thread(target=run_turn, args=(audio_np,), daemon=True).start()

    vad = VADProcessor(on_utterance_callback=on_utterance)
    await ws.send_text(json.dumps({"type": "connected", "voice": VC.TTS_BACKEND}))
    frame_len = VC.VAD_FRAME_BYTES

    try:
        while True:
            msg = await ws.receive()
            if msg.get("type") == "websocket.disconnect":
                break
            data = msg.get("bytes")
            if data is not None:
                usable = (len(data) // frame_len) * frame_len
                for i in range(0, usable, frame_len):
                    vad.process_frame(bytes(data[i:i + frame_len]))
                continue
            text = msg.get("text")
            if not text:
                continue
            try:
                payload = json.loads(text)
            except Exception:
                continue
            if payload.get("type") == "end_call":
                break
            if payload.get("type") == "sources":
                turn_state["sources"] = parse_sources(payload.get("sources"))
            if payload.get("type") == "interrupt":
                with turn_lock:
                    turn_state["id"] += 1
                assistant_speaking.clear()
                vad.reset()
                send_text({"type": "interrupted"})
    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.info("voice socket ended: %s", e)
    finally:
        with turn_lock:
            turn_state["id"] += 1   # abandon any in-flight reply
