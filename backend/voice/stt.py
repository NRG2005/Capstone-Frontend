"""Speech-to-text with faster-whisper (CTranslate2). One shared model per process."""
from __future__ import annotations

import logging
import threading
import time

import numpy as np

from . import config as C

logger = logging.getLogger(__name__)


class Transcriber:
    def __init__(self):
        from faster_whisper import WhisperModel
        logger.info("Loading Whisper '%s' on %s (%s)", C.WHISPER_MODEL, C.WHISPER_DEVICE, C.WHISPER_COMPUTE_TYPE)
        t0 = time.time()
        self.model = WhisperModel(C.WHISPER_MODEL, device=C.WHISPER_DEVICE, compute_type=C.WHISPER_COMPUTE_TYPE)
        logger.info("Whisper loaded in %.1fs", time.time() - t0)

    def transcribe(self, audio: np.ndarray) -> str:
        """audio: int16 PCM mono @16 kHz."""
        audio_f32 = audio.astype(np.float32) / 32768.0
        segments, _info = self.model.transcribe(
            audio_f32, language=C.WHISPER_LANGUAGE, beam_size=C.WHISPER_BEAM_SIZE,
            vad_filter=C.WHISPER_VAD_FILTER, word_timestamps=False,
        )
        return " ".join(s.text.strip() for s in segments).strip()


_lock = threading.Lock()
_transcriber: Transcriber | None = None
_failed = False


def get_transcriber() -> Transcriber | None:
    global _transcriber, _failed
    if _transcriber is not None or _failed:
        return _transcriber
    with _lock:
        if _transcriber is None and not _failed:
            try:
                _transcriber = Transcriber()
            except Exception as e:  # pragma: no cover - environment dependent
                logger.error("STT unavailable: %s", e)
                _failed = True
    return _transcriber
