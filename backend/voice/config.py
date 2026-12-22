"""Voice settings. Everything is overridable from the root .env (see .env.example)."""
from __future__ import annotations

import os


def _has_cuda() -> bool:
    try:
        import ctranslate2
        return ctranslate2.get_cuda_device_count() > 0
    except Exception:
        return False


# ── Audio capture / VAD (browser streams 16 kHz mono PCM16 in 30 ms frames) ──
SAMPLE_RATE = 16000
VAD_FRAME_MS = 30
VAD_FRAME_SAMPLES = int(SAMPLE_RATE * VAD_FRAME_MS / 1000)
VAD_FRAME_BYTES = VAD_FRAME_SAMPLES * 2
VAD_AGGRESSIVENESS = 3
VAD_SILENCE_FRAMES = 17          # 30 ms x 17 ≈ 510 ms of silence ends an utterance
MAX_UTTERANCE_SEC = 15

# ── Speech-to-text (faster-whisper) ──────────────────────────────────────────
WHISPER_MODEL = os.getenv("VOICE_WHISPER_MODEL", "base.en")
WHISPER_DEVICE = os.getenv("VOICE_WHISPER_DEVICE") or ("cuda" if _has_cuda() else "cpu")
WHISPER_COMPUTE_TYPE = os.getenv("VOICE_WHISPER_COMPUTE_TYPE") or ("float16" if WHISPER_DEVICE == "cuda" else "int8")
WHISPER_LANGUAGE = "en"
WHISPER_BEAM_SIZE = 1
WHISPER_VAD_FILTER = False

# ── Text-to-speech ───────────────────────────────────────────────────────────
# "teacher" = the fine-tuned F5-TTS model of the lecturer's voice (falls back to edge-tts
#             automatically if the model files are missing or cannot be loaded).
# "edge"    = Microsoft Edge neural voice only.
TTS_BACKEND = os.getenv("VOICE_TTS_BACKEND", "teacher").strip().lower()
EDGE_TTS_VOICE = os.getenv("VOICE_EDGE_VOICE", "en-US-AriaNeural")
OUTPUT_SAMPLE_RATE = 24000

# Teacher voice engine
TEACHER_DEVICE = os.getenv("TEACHER_VOICE_DEVICE", "").strip()        # cuda | mps | cpu | "" (auto)
TEACHER_NFE_STEPS = int(os.getenv("TEACHER_VOICE_NFE_STEPS", "32"))   # 32 = F5-TTS default (AV narration)
# Live conversation (voice agent, chat read-aloud): fewer denoising steps = about twice as fast. On a CUDA GPU
# there is no need to trade quality, so it defaults to the full 32 there and to 16 elsewhere.
TEACHER_REALTIME_NFE_STEPS = int(os.getenv("TEACHER_VOICE_REALTIME_NFE_STEPS", "0"))  # 0 = auto
TEACHER_SEED = int(os.getenv("TEACHER_VOICE_SEED", "1234"))
VOICE_SPEED = float(os.getenv("TEACHER_VOICE_SPEED", "0.9"))          # 1.0 = as recorded; lower is slower

# Smooth playback for the voice agent: when speech is generated more slowly than it is spoken, hold the reply back
# until enough audio is buffered that playback cannot run dry (no pauses mid-answer). On a fast GPU it has no effect.
SMOOTH_PLAYBACK = os.getenv("VOICE_SMOOTH_PLAYBACK", "1").strip().lower() not in ("0", "false", "no", "off")
SMOOTH_MARGIN = float(os.getenv("VOICE_SMOOTH_MARGIN", "1.15"))        # safety factor on the measured speed
SMOOTH_MAX_WAIT_S = float(os.getenv("VOICE_SMOOTH_MAX_WAIT_S", "150"))  # never hold an answer back longer than this
