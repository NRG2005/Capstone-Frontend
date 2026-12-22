# Vendored: F5-TTS (inference subset)

`f5_tts/` is the inference-only part of [F5-TTS](https://github.com/SWivid/F5-TTS) v1.1.22 (MIT licence,
`f5_tts/LICENSE`) as it was used to fine-tune and run the teacher's voice in the Voice Replication
module. Training, evaluation and Gradio code are not included. `backend/voice/teacher.py` adds this folder to
`sys.path` so `import f5_tts` resolves here.

The pretrained F5-TTS weights are CC-BY-NC: the fine-tuned teacher model derived from them is for
non-commercial (course/research) use only.

Only change: the per-call `print()` echoes in `infer_process` / `preprocess_ref_audio_text` were removed so server logs stay readable.
