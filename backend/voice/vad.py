"""Voice activity detection (webrtcvad): feeds 30 ms frames, emits whole utterances."""
from __future__ import annotations

import collections

import numpy as np
import webrtcvad

from .config import (MAX_UTTERANCE_SEC, SAMPLE_RATE, VAD_AGGRESSIVENESS, VAD_FRAME_BYTES, VAD_FRAME_MS,
                     VAD_SILENCE_FRAMES)


class VADProcessor:
    """IDLE -> SPEAKING state machine over raw 16-bit PCM frames."""

    def __init__(self, on_utterance_callback):
        self.vad = webrtcvad.Vad(VAD_AGGRESSIVENESS)
        self.on_utterance = on_utterance_callback
        self._speaking = False
        self._silence_count = 0
        self._audio_buf: list[np.ndarray] = []
        self._max_frames = int(MAX_UTTERANCE_SEC * 1000 / VAD_FRAME_MS)
        self._pre_roll = collections.deque(maxlen=8)  # ~240 ms so the first syllable is kept

    def process_frame(self, frame_bytes: bytes) -> bool:
        if len(frame_bytes) != VAD_FRAME_BYTES:
            return self._speaking
        is_speech = self.vad.is_speech(frame_bytes, SAMPLE_RATE)
        frame = np.frombuffer(frame_bytes, dtype="int16").copy()

        if not self._speaking:
            self._pre_roll.append(frame)
            if is_speech:
                self._speaking = True
                self._silence_count = 0
                self._audio_buf = list(self._pre_roll)
        else:
            self._audio_buf.append(frame)
            self._silence_count = 0 if is_speech else self._silence_count + 1
            if self._silence_count >= VAD_SILENCE_FRAMES or len(self._audio_buf) >= self._max_frames:
                self._flush()
        return self._speaking

    def _flush(self):
        if self._audio_buf:
            self.on_utterance(np.concatenate(self._audio_buf))
        self.reset()

    def force_flush(self):
        self._flush()

    def reset(self):
        self._audio_buf = []
        self._speaking = False
        self._silence_count = 0
        self._pre_roll.clear()

    @property
    def is_speaking(self) -> bool:
        return self._speaking
