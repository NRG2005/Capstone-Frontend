"""One text-to-speech interface for the whole product.

Default backend is the teacher's cloned voice. If the model files are missing (or it cannot be
loaded on this machine) the product keeps working with Microsoft Edge's neural voice, and the
status endpoint says so.

    get_synthesizer().synthesize(text)  -> (int16 PCM bytes, sample_rate)      voice agent
    speak_to_file(text, path_stem)      -> (file_path, duration_seconds)       AV summary narration
"""
from __future__ import annotations

import asyncio
import io
import logging
import os
import subprocess
import tempfile
import threading
import wave

import numpy as np

from . import config as C
from .teacher import get_teacher_voice

logger = logging.getLogger(__name__)


def pcm16(wave_f32: np.ndarray) -> bytes:
    return (np.clip(wave_f32, -1.0, 1.0) * 32767.0).astype(np.int16).tobytes()


def wav_bytes(pcm: bytes, sample_rate: int) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(sample_rate)
        f.writeframes(pcm)
    return buf.getvalue()


class TeacherTTS:
    """The lecturer's voice (F5-TTS)."""
    name = "teacher"
    plays_directly = False

    def __init__(self):
        self.voice = get_teacher_voice()

    def synthesize(self, text: str, realtime: bool = False) -> tuple[bytes, int]:
        wave_f32, sr = self.voice.synthesize(text, realtime=realtime)
        return pcm16(wave_f32), sr


class EdgeTTS:
    """Microsoft Edge neural voice (fallback)."""
    name = "edge"
    plays_directly = False

    def __init__(self):
        import edge_tts  # noqa: F401  (fail early if missing)
        self._loop = asyncio.new_event_loop()
        threading.Thread(target=self._loop.run_forever, daemon=True).start()

    def synthesize(self, text: str, realtime: bool = False) -> tuple[bytes, int]:
        fut = asyncio.run_coroutine_threadsafe(self._mp3(text), self._loop)
        return self._decode(fut.result(timeout=30))

    async def _mp3(self, text: str) -> bytes:
        import edge_tts
        buf = io.BytesIO()
        async for chunk in edge_tts.Communicate(text, C.EDGE_TTS_VOICE, rate=f"{round((C.VOICE_SPEED - 1) * 100):+d}%").stream():
            if chunk["type"] == "audio":
                buf.write(chunk["data"])
        return buf.getvalue()

    @staticmethod
    def _decode(mp3: bytes) -> tuple[bytes, int]:
        with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as f:
            f.write(mp3)
            path = f.name
        try:
            r = subprocess.run(["ffmpeg", "-y", "-i", path, "-f", "s16le", "-ar", str(C.OUTPUT_SAMPLE_RATE),
                                "-ac", "1", "-loglevel", "error", "pipe:1"], capture_output=True, timeout=30)
            return r.stdout, C.OUTPUT_SAMPLE_RATE
        finally:
            os.unlink(path)


class Synthesizer:
    """Teacher voice first, Edge fallback. Never raises for a missing teacher model."""

    def __init__(self):
        self._edge: EdgeTTS | None = None
        self._edge_lock = threading.Lock()
        self.last_backend: str | None = None
        self._teacher = TeacherTTS() if C.TTS_BACKEND == "teacher" else None

    def _edge_tts(self) -> EdgeTTS:
        with self._edge_lock:
            if self._edge is None:
                self._edge = EdgeTTS()
            return self._edge

    def synthesize(self, text: str, realtime: bool = False) -> tuple[bytes, int]:
        if self._teacher is not None and not get_teacher_voice().load_error:
            try:
                out = self._teacher.synthesize(text, realtime=realtime)
                self.last_backend = "teacher"
                return out
            except Exception as e:
                logger.warning("Teacher voice unavailable (%s) — falling back to edge-tts", e)
        out = self._edge_tts().synthesize(text, realtime=realtime)
        self.last_backend = "edge"
        return out

    # file output for narration
    def to_file(self, text: str, stem: str) -> tuple[str, float]:
        pcm, sr = self.synthesize(text)
        path = f"{stem}.wav"
        with open(path, "wb") as f:
            f.write(wav_bytes(pcm, sr))
        return path, len(pcm) / 2 / sr


_synth: Synthesizer | None = None
_synth_lock = threading.Lock()


def get_synthesizer() -> Synthesizer:
    global _synth
    if _synth is None:
        with _synth_lock:
            if _synth is None:
                _synth = Synthesizer()
    return _synth


def speak_to_file(text: str, stem: str) -> tuple[str, float]:
    """Narrate `text` into `<stem>.wav` in the teacher's voice. Returns (path, seconds)."""
    return get_synthesizer().to_file(text, stem)


def status() -> dict:
    t = get_teacher_voice()
    return {
        "configured_backend": C.TTS_BACKEND,
        "active_backend": (_synth.last_backend if _synth and _synth.last_backend else
                           ("teacher" if C.TTS_BACKEND == "teacher" and t.files_present else "edge")),
        "teacher": {
            "model_dir": str(t.model_dir),
            "files_present": t.files_present,
            "missing_files": t.missing_files(),
            "loaded": t.loaded,
            "device": t.device,
            "error": t.load_error,
        },
        "stt": {"model": C.WHISPER_MODEL, "device": C.WHISPER_DEVICE},
    }
