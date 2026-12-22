"""The teacher's voice: fine-tuned F5-TTS (see the Voice Replication module).

    text  ->  spoken_form (digits/symbols -> words)  ->  F5-TTS  ->  mel  ->  Vocos  ->  waveform
                                                          ^
                                    ~6 s teacher clip + its transcript (voice prompt)

Long text is fine: F5-TTS' own inference splits it at sentence boundaries into chunks that fit its
~30 s window and cross-fades them, so a whole slide narration can be passed in one call.

The model is loaded lazily (about 20 s, ~2 GB of memory) and shared by the whole process.
Inference is serialised with a lock because the model is not thread-safe.
"""
from __future__ import annotations

import logging
import re
import sys
import threading
import time
from pathlib import Path

import numpy as np

from .. import settings
from . import config as C

logger = logging.getLogger(__name__)

VENDOR_DIR = Path(__file__).resolve().parent / "vendor"
REQUIRED_FILES = ("teacher_f5.safetensors", "vocab.txt", "voice_prompt.wav", "voice_prompt.txt")


def spoken_form(text: str) -> str:
    """Digits and symbols -> words, the way the teacher says them (0x41 -> 'zero X four one', 100% -> 'one hundred percent')."""
    from num2words import num2words

    def hex_(m):
        return " zero X " + " ".join(num2words(int(c)) if c.isdigit() else c.upper() for c in m.group(1)) + " "

    t = re.sub(r"\b0[xX]([0-9a-fA-F]+)\b", hex_, text)
    t = re.sub(r"%\s*([a-zA-Z])\b", lambda m: " percent " + m.group(1).upper() + " ", t)
    t = re.sub(r"(\d+(?:\.\d+)?)\s*%", lambda m: m.group(1) + " percent", t)
    t = re.sub(r"\d+\.\d+|\d+",
               lambda m: num2words(float(m.group()) if "." in m.group() else int(m.group())).replace("-", " "), t)
    for sym, word in {"&": " and ", "+": " plus ", "=": " equals ", "@": " at ", "#": " hash ", "\\": " backslash ", "*": " star "}.items():
        t = t.replace(sym, word)
    t = " ".join(t.split())
    return re.sub(r"\s+([,.;:?!])", r"\1", t)


def pick_device() -> str:
    if C.TEACHER_DEVICE:
        return C.TEACHER_DEVICE
    import torch
    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


class TeacherVoice:
    """Lazy, thread-safe wrapper around the fine-tuned model."""

    sample_rate = 24000

    def __init__(self, model_dir: Path | None = None):
        self.model_dir = Path(model_dir or settings.TEACHER_VOICE_DIR)
        self.device: str | None = None
        self._loaded = False
        self._load_error: str | None = None
        self._load_lock = threading.Lock()
        self._infer_lock = threading.Lock()

    # ── availability ────────────────────────────────────────────────────────
    def missing_files(self) -> list[str]:
        return [f for f in REQUIRED_FILES if not (self.model_dir / f).exists()]

    @property
    def files_present(self) -> bool:
        return not self.missing_files()

    @property
    def loaded(self) -> bool:
        return self._loaded

    @property
    def load_error(self) -> str | None:
        return self._load_error

    # ── loading ─────────────────────────────────────────────────────────────
    def load(self) -> None:
        """Load model + vocoder + voice prompt. Raises RuntimeError if not possible."""
        if self._loaded:
            return
        with self._load_lock:
            if self._loaded:
                return
            if self._load_error:
                raise RuntimeError(self._load_error)
            missing = self.missing_files()
            if missing:
                self._load_error = (f"Teacher voice model files not found in {self.model_dir} "
                                    f"(missing: {', '.join(missing)}). See README → 'Teacher voice model'.")
                raise RuntimeError(self._load_error)
            try:
                self._load_impl()
            except Exception as e:
                self._load_error = f"Teacher voice failed to load: {e}"
                logger.exception("teacher voice load failed")
                raise RuntimeError(self._load_error) from e

    def _load_impl(self) -> None:
        if str(VENDOR_DIR) not in sys.path:
            sys.path.insert(0, str(VENDOR_DIR))
        import os
        os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
        try:
            import certifi
            os.environ.setdefault("SSL_CERT_FILE", certifi.where())
        except ImportError:
            pass
        from omegaconf import OmegaConf
        from f5_tts.infer.utils_infer import load_model, load_vocoder, preprocess_ref_audio_text
        from f5_tts.model import DiT

        self.device = pick_device()
        logger.info("Loading teacher voice on %s (first load takes ~20 s)...", self.device)
        t0 = time.time()
        arch = OmegaConf.to_container(OmegaConf.load(VENDOR_DIR / "f5_tts/configs/F5TTS_v1_Base.yaml").model.arch)
        self._vocoder = load_vocoder(vocoder_name="vocos", device=self.device)
        # the saved file holds the raw fine-tuned weights, so use_ema=False
        self._model = load_model(DiT, arch, str(self.model_dir / "teacher_f5.safetensors"), mel_spec_type="vocos",
                                 vocab_file=str(self.model_dir / "vocab.txt"), use_ema=False, device=self.device)
        self._ref_audio, self._ref_text = preprocess_ref_audio_text(
            str(self.model_dir / "voice_prompt.wav"),
            (self.model_dir / "voice_prompt.txt").read_text(encoding="utf-8").strip(),
            show_info=lambda *a, **k: None)
        self._loaded = True
        logger.info("Teacher voice ready in %.1fs", time.time() - t0)

    def _nfe(self, realtime: bool) -> int:
        if not realtime:
            return C.TEACHER_NFE_STEPS
        if C.TEACHER_REALTIME_NFE_STEPS > 0:
            return C.TEACHER_REALTIME_NFE_STEPS
        return C.TEACHER_NFE_STEPS if self.device == "cuda" else min(16, C.TEACHER_NFE_STEPS)

    # ── synthesis ───────────────────────────────────────────────────────────
    def synthesize(self, text: str, realtime: bool = False) -> tuple[np.ndarray, int]:
        """Speak `text` in the teacher's voice. Returns (float32 mono waveform, sample_rate).

        realtime=True is for live conversation: fewer denoising steps on non-CUDA hardware (faster, slightly less polished)."""
        text = (text or "").strip()
        if not text:
            return np.zeros(0, dtype=np.float32), self.sample_rate
        self.load()
        import torch
        from f5_tts.infer.utils_infer import infer_process

        spoken = spoken_form(text)
        with self._infer_lock:
            torch.manual_seed(C.TEACHER_SEED)
            wave, sr, _ = infer_process(
                self._ref_audio, self._ref_text, spoken, self._model, self._vocoder,
                mel_spec_type="vocos", nfe_step=self._nfe(realtime), speed=C.VOICE_SPEED, device=self.device,
                show_info=lambda *a, **k: None, progress=None)
        return np.asarray(wave, dtype=np.float32), int(sr)


_teacher: TeacherVoice | None = None
_teacher_lock = threading.Lock()


def get_teacher_voice() -> TeacherVoice:
    global _teacher
    if _teacher is None:
        with _teacher_lock:
            if _teacher is None:
                _teacher = TeacherVoice()
    return _teacher
