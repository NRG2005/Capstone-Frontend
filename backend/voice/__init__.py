"""Voice: the teacher's cloned voice (F5-TTS), speech-to-text, voice-activity detection.

Public entry points used by the other modules:

    from backend.voice.synth import get_synthesizer          # chatbot voice agent (PCM)
    from backend.voice.synth import speak_to_file            # AV summary narration (wav/mp3 file)
"""
from .. import settings  # noqa: F401  (loads the single .env before anything reads it)
