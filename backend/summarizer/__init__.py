"""Lecture summarizer: GPU video cleaner (Whisper + ModernBERT/GLiNER + FFmpeg) and lecture-topic segmentation.

Converted from the Colab notebook ``Lecture_Video_Cleaner_Automated`` and ``topic_segmentation_new2.py``.
Heavy models load lazily, on the first job, and use CUDA when it is available."""
from .. import settings  # noqa: F401
