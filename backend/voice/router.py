"""Voice HTTP API: status, transcription, synthesis (data-URL for the chat bubble, wav for previews)."""
from __future__ import annotations

import base64
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel

from . import synth
from .stt import get_transcriber

router = APIRouter(prefix="/voice", tags=["voice"])


class SpeakRequest(BaseModel):
    text: str


@router.get("/status")
def voice_status():
    return synth.status()


@router.post("/transcribe")
async def transcribe(audio: UploadFile = File(None)):
    """Transcribe browser-recorded audio (webm/ogg/wav) with the server-side Whisper model."""
    if audio is None:
        return {"success": False, "error": "No audio file provided", "use_browser_stt": True}
    if shutil.which("ffmpeg") is None:
        return {"success": False, "error": "ffmpeg not installed", "use_browser_stt": True}
    transcriber = get_transcriber()
    if transcriber is None:
        return {"success": False, "error": "Server-side STT not available", "use_browser_stt": True}

    src = pcm = None
    try:
        suffix = Path(audio.filename or "audio.webm").suffix or ".webm"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as f:
            f.write(await audio.read())
            src = f.name
        pcm = src + ".s16le"
        subprocess.run(["ffmpeg", "-y", "-i", src, "-ac", "1", "-ar", "16000", "-f", "s16le", "-loglevel", "error", pcm],
                       check=True, capture_output=True, timeout=30)
        data = np.fromfile(pcm, dtype=np.int16)
        if data.size == 0:
            return {"success": False, "error": "Decoded audio was empty"}
        return {"success": True, "transcript": transcriber.transcribe(data)}
    except Exception as e:
        return {"success": False, "error": str(e), "use_browser_stt": True}
    finally:
        for p in (src, pcm):
            if p and os.path.exists(p):
                os.unlink(p)


@router.post("/synthesize")
def synthesize(req: SpeakRequest):
    """Speak a chat reply. Returns a playable data URL (teacher voice, edge-tts fallback)."""
    text = (req.text or "").strip()
    if not text:
        return {"success": False, "error": "No text provided", "use_browser_tts": True}
    try:
        pcm, sr = synth.get_synthesizer().synthesize(text, realtime=True)
        if not pcm:
            return {"success": False, "error": "TTS returned empty audio", "use_browser_tts": True}
        b64 = base64.b64encode(synth.wav_bytes(pcm, sr)).decode("ascii")
        return {"success": True, "audio_data_url": f"data:audio/wav;base64,{b64}", "sample_rate": sr,
                "voice": synth.get_synthesizer().last_backend}
    except Exception as e:
        return {"success": False, "error": str(e), "use_browser_tts": True}


@router.post("/speak")
def speak(req: SpeakRequest):
    """Speak any text in the teacher's voice and return the wav (used for narration previews)."""
    text = (req.text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="No text provided")
    try:
        pcm, sr = synth.get_synthesizer().synthesize(text)
    except Exception as e:
        raise HTTPException(status_code=503, detail=str(e))
    if not pcm:
        raise HTTPException(status_code=502, detail="TTS returned empty audio")
    return Response(content=synth.wav_bytes(pcm, sr), media_type="audio/wav",
                    headers={"X-Voice": synth.get_synthesizer().last_backend or ""})
