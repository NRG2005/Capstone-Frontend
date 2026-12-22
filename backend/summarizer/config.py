"""Cleaner settings (the notebook's ``CFG`` plus its tuning knobs) and runtime device detection."""
from __future__ import annotations

import os
import shutil
import subprocess
from dataclasses import asdict, dataclass, field, fields


@dataclass
class CleanerConfig:
    # Whisper model: tiny | base | small | medium | large-v3   (medium = best balance on a T4)
    whisper_model: str = field(default_factory=lambda: os.getenv("SUMMARIZER_WHISPER_MODEL", "medium"))
    # Language code ("en", "hi", "te", "ta", "kn", ...) or None to auto-detect
    language: str | None = "en"
    # Starting VAD threshold — overridden automatically by the speaker profiler
    vad_threshold_default: float = 0.35
    # Minimum inter-segment silence (seconds) to cut
    min_silence_sec: float = 1.0
    # Cut word-level gaps longer than this inside a segment
    mid_sentence_pause_sec: float = 1.5
    # Minutes at the start/end of class that get extra off-topic scrutiny
    boundary_window_min: float = 5.0
    # Discard kept segments shorter than this
    min_segment_duration_sec: float = 2.5
    # Merge keep-segments separated by less than this
    merge_gap_sec: float = 0.8
    # Soft buffer added around each kept segment
    segment_padding_sec: float = 0.15
    # Use GPU encoding (h264_nvenc) when available
    use_gpu_encoding: bool = True
    # Video quality: 18 = best quality, 28 = smallest file
    video_crf: int = 23
    # Optional manual VAD overrides (the notebook's tuning guide); None = use the speaker profile
    vad_threshold: float | None = None
    speech_pad_ms: int | None = None
    # Classifier score thresholds per category (lower = removes more, may cut real teaching)
    thresholds: dict = field(default_factory=lambda: {
        "scolding": 0.26, "attendance": 0.40, "tech_setup": 0.38,
        "off_topic_boundary": 0.38, "filler": 0.50,
    })

    @classmethod
    def from_dict(cls, data: dict | None) -> "CleanerConfig":
        data = data or {}
        known = {f.name for f in fields(cls)}
        cfg = cls(**{k: v for k, v in data.items() if k in known and k != "thresholds"})
        if isinstance(data.get("thresholds"), dict):
            cfg.thresholds = {**cfg.thresholds, **{k: float(v) for k, v in data["thresholds"].items()}}
        return cfg

    def to_dict(self) -> dict:
        return asdict(self)

    def transcription_key(self) -> dict:
        """Settings that invalidate the cached transcript when changed."""
        return {"whisper_model": self.whisper_model, "language": self.language}


def runtime_info() -> dict:
    """What this machine can do — shown in the UI so users know whether a GPU is in use."""
    info = {"cuda": False, "device_name": None, "device": "cpu", "nvenc": False, "ffmpeg": shutil.which("ffmpeg") is not None}
    try:
        import torch
        if torch.cuda.is_available():
            info.update(cuda=True, device="cuda", device_name=torch.cuda.get_device_name(0))
        elif getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
            info.update(device="mps", device_name="Apple GPU (MPS)")
    except Exception:
        pass
    if info["ffmpeg"]:
        try:
            enc = subprocess.run(["ffmpeg", "-hide_banner", "-encoders"], capture_output=True, text=True, timeout=10).stdout
            info["nvenc"] = "h264_nvenc" in enc and info["cuda"]
        except Exception:
            pass
    return info
