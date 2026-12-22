"""Lecture video cleaner — the Colab notebook as a service.

Pipeline (same logic and thresholds as the notebook):

    ffmpeg audio -> speaker profile (SNR / pitch -> VAD thresholds)
      -> faster-whisper word timestamps (cached)
      -> split on mid-sentence pauses
      -> rules + ModernBERT NLI + GLiNER person detection  (lecture / scolding / attendance / ...)
      -> keep-segment timeline -> ffmpeg cut & merge -> cleaned audio -> transcripts remapped to the cleaned video

The work is split in two so a teacher can review what will be removed:

    analyze(...)   steps up to the removal log            (needs the GPU models, slow part cached)
    render(...)    cut & merge, cleaned audio, transcripts (ffmpeg)

Every step reports progress through ``progress(pct, message)`` and logs through ``logging``.
"""
from __future__ import annotations

import json
import logging
import os
import re
import shutil
import subprocess
import threading
from collections import Counter
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Callable

import numpy as np

from .config import CleanerConfig

logger = logging.getLogger(__name__)
Progress = Callable[[int, str], None]


def _noop(_pct: int, _msg: str) -> None:
    pass


def fmt_time(t: float) -> str:
    h, rem = divmod(int(t), 3600)
    m, s = divmod(rem, 60)
    return f"{h:02d}:{m:02d}:{s:02d}"


def _run(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


# ═══════════════════════════════════════════════════════════════════════════
# Video info
# ═══════════════════════════════════════════════════════════════════════════

def probe_video(path: str) -> dict:
    r = _run(["ffprobe", "-v", "error", "-show_entries",
              "format=duration,size,bit_rate:stream=codec_type,codec_name,width,height,bit_rate,avg_frame_rate",
              "-of", "json", path])
    if r.returncode != 0:
        raise RuntimeError(f"ffprobe could not read the video: {r.stderr[-300:]}")
    data = json.loads(r.stdout)
    fmt = data.get("format", {})
    info = {
        "duration_sec": float(fmt.get("duration", 0) or 0),
        "size_mb": round(int(fmt.get("size", 0) or 0) / 1e6, 1),
        "bitrate_mbps": round(int(fmt.get("bit_rate", 0) or 0) / 1e6, 2),
        "video": None, "audio": None,
    }
    for s in data.get("streams", []):
        if s.get("codec_type") == "video" and not info["video"]:
            info["video"] = {"codec": s.get("codec_name"), "width": s.get("width"), "height": s.get("height"),
                             "fps": s.get("avg_frame_rate"), "bitrate": s.get("bit_rate")}
        elif s.get("codec_type") == "audio" and not info["audio"]:
            info["audio"] = {"codec": s.get("codec_name"), "bitrate": s.get("bit_rate")}
    if info["duration_sec"] <= 0:
        raise RuntimeError("The video has no readable duration.")
    return info


# ═══════════════════════════════════════════════════════════════════════════
# Audio extraction + speaker profile
# ═══════════════════════════════════════════════════════════════════════════

@dataclass
class SpeakerProfile:
    rms_speech_db: float
    rms_noise_db: float
    snr_db: float
    median_pitch_hz: float
    pitch_variability: float
    speaking_rate_wpm: float
    vad_threshold: float
    speech_pad_ms: int
    min_silence_ms: int
    voice_type: str


def extract_audio(video_path: str, out_path: str) -> None:
    r = _run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-i", video_path,
              "-ar", "16000", "-ac", "1", "-vn", "-y", out_path])
    if r.returncode != 0:
        raise RuntimeError(f"Audio extraction failed: {r.stderr[-400:]}")
    logger.info("Audio extracted (%.1f MB)", os.path.getsize(out_path) / 1e6)


def profile_speaker(audio_path: str, cfg: CleanerConfig, sample_duration_sec: float = 90.0) -> SpeakerProfile:
    import librosa
    logger.info("Profiling a %ds sample of the teacher's voice...", int(sample_duration_sec))
    total = librosa.get_duration(path=audio_path)
    sample = min(sample_duration_sec, total)
    start = max(0, total / 2 - sample / 2)
    y, sr = librosa.load(audio_path, sr=16000, offset=start, duration=sample)

    frame_len, hop = int(0.025 * sr), int(0.010 * sr)
    rms = librosa.feature.rms(y=y, frame_length=frame_len, hop_length=hop)[0]
    rms_db = librosa.amplitude_to_db(rms + 1e-9)
    noise_db = float(np.percentile(rms_db, 15))
    speech_db = float(np.percentile(rms_db, 70))
    snr_db = speech_db - noise_db

    f0 = librosa.yin(y, fmin=librosa.note_to_hz("C2"), fmax=librosa.note_to_hz("C7"), sr=sr, hop_length=hop)
    voiced = f0[np.isfinite(f0) & (f0 >= 65) & (f0 <= 1000)]
    pitch = float(np.median(voiced)) if len(voiced) else 150.0
    pitch_var = float(np.std(voiced)) if len(voiced) else 0.0

    if snr_db >= 25:
        vad, vtype = 0.45, "loud"
    elif snr_db >= 15:
        vad, vtype = 0.30, "normal"
    else:
        vad, vtype = 0.18, "soft"

    pad = 300 if pitch > 200 else 200
    min_sil = int(cfg.min_silence_sec * 1000)
    if vtype == "soft":
        min_sil = max(min_sil, 1200)

    p = SpeakerProfile(round(speech_db, 1), round(noise_db, 1), round(snr_db, 1), round(pitch, 1),
                       round(pitch_var, 1), 0.0, vad, pad, min_sil, vtype)
    logger.info("Speaker profile: %s voice, SNR %.1f dB, pitch %.0f Hz, VAD threshold %s", vtype, snr_db, pitch, vad)
    return p


# ═══════════════════════════════════════════════════════════════════════════
# Transcription (faster-whisper)
# ═══════════════════════════════════════════════════════════════════════════

_whisper_cache: dict = {}
_model_lock = threading.Lock()


def _device() -> str:
    try:
        import torch
        return "cuda" if torch.cuda.is_available() else "cpu"
    except Exception:
        return "cpu"


def _whisper(name: str):
    with _model_lock:
        if name not in _whisper_cache:
            from faster_whisper import WhisperModel
            dev = _device()
            compute = "float16" if dev == "cuda" else "int8"
            logger.info("Loading Whisper '%s' on %s (%s)...", name, dev, compute)
            _whisper_cache.clear()  # keep only one Whisper model in memory
            _whisper_cache[name] = WhisperModel(name, device=dev, compute_type=compute)
        return _whisper_cache[name]


def transcribe(audio_path: str, cfg: CleanerConfig, profile: SpeakerProfile, duration: float,
               progress: Progress = _noop) -> list[dict]:
    model = _whisper(cfg.whisper_model)
    logger.info("Transcribing (VAD threshold=%s, pad=%sms)...", profile.vad_threshold, profile.speech_pad_ms)
    segments_iter, info = model.transcribe(
        audio_path, language=cfg.language, word_timestamps=True, vad_filter=True,
        vad_parameters={"threshold": profile.vad_threshold, "min_speech_duration_ms": 250,
                        "min_silence_duration_ms": profile.min_silence_ms, "speech_pad_ms": profile.speech_pad_ms},
        beam_size=5, best_of=5, temperature=0.0)
    segments = []
    for i, seg in enumerate(segments_iter):
        segments.append({
            "id": i, "start": round(seg.start, 3), "end": round(seg.end, 3), "text": seg.text.strip(),
            "words": [{"word": w.word, "start": round(w.start, 3), "end": round(w.end, 3)} for w in (seg.words or [])],
        })
        if (i + 1) % 25 == 0:
            logger.info("  %d segments, %.1f min transcribed", i + 1, seg.end / 60)
            progress(min(55, 20 + int(35 * seg.end / max(duration, 1))), f"Transcribing… {seg.end / 60:.0f} of {duration / 60:.0f} min")
    words = sum(len(s["text"].split()) for s in segments)
    profile.speaking_rate_wpm = round(words / max(duration / 60, 1e-6), 1)
    logger.info("Transcription complete: %d segments, %d words, language=%s", len(segments), words, info.language)
    return segments


def split_on_mid_sentence_pauses(segments: list[dict], pause_threshold: float) -> list[dict]:
    """Whisper segments hide long pauses *inside* a sentence; split there so the gap can be cut."""
    result, next_id = [], 0
    for seg in segments:
        words = seg.get("words", [])
        split_at = [j for j in range(1, len(words)) if words[j]["start"] - words[j - 1]["end"] > pause_threshold]
        if len(words) < 2 or not split_at:
            result.append({**seg, "id": next_id})
            next_id += 1
            continue
        bounds = [0] + split_at + [len(words)]
        for k in range(len(bounds) - 1):
            chunk = words[bounds[k]:bounds[k + 1]]
            if not chunk:
                continue
            result.append({"id": next_id, "start": chunk[0]["start"], "end": chunk[-1]["end"],
                           "text": " ".join(w["word"].strip() for w in chunk).strip(), "words": chunk,
                           "_split_from": seg["id"]})
            next_id += 1
    if len(result) > len(segments):
        logger.info("Mid-sentence splits: +%d sub-segments (pauses > %.1fs)", len(result) - len(segments), pause_threshold)
    return result


# ═══════════════════════════════════════════════════════════════════════════
# Classification: rules + ModernBERT NLI + GLiNER
# ═══════════════════════════════════════════════════════════════════════════

CLASS_LABELS = [
    "The teacher explains concepts from the academic lesson.",
    "The teacher reprimands a student for talking or misbehaving.",
    "The teacher calls a student's name or records attendance.",
    "The teacher chats casually about something unrelated to the lesson.",
    "The teacher checks the microphone, camera, or audio equipment.",
    "The speaker says only a brief filler or acknowledgment.",
]
LABEL_TO_CATEGORY = dict(zip(CLASS_LABELS, ["lecture", "scolding", "attendance", "off_topic_boundary", "tech_setup", "filler"]))

_RE_ATTENDANCE_STRONG = re.compile(
    r"\b(roll\s*(?:no|number|call)|taking\s*attendance|mark\s*(?:attendance|present)|"
    r"calling\s*names?|who\s*is\s*(?:present|absent)|please\s*(?:say|respond)\s*(?:present|here)|"
    r"confirm\s+(?:your\s+)?attendance|attendance\s+please|say\s+present)\b", re.I)
_RE_ATTENDANCE_RESPONSE = re.compile(r"^\s*(yes|yeah|yep|present|here|absent|no\s*ma'?am|ma'?am|sir)\s*[.!?]?\s*$", re.I)
_RE_SCOLDING = re.compile(
    r"\b(why\s+(?:are|were)\s+you\s+(?:sleeping|sleep|talking|chatting|not\s+listening|"
    r"not\s+paying\s+attention)|are\s+you\s+sleeping|"
    r"stop\s+(?:talking|chatting|disturbing|making\s+noise)|"
    r"shut\s*up|keep\s+(?:quiet|silent|silence)|"
    r"how\s+many\s+times\s+(?:have\s+i|do\s+i|must\s+i)|"
    r"you\s+are\s+(?:not\s+)?listening|pay\s+attention|"
    r"behave\s+yourself|get\s+out\s+(?:of\s+the\s+)?class|"
    r"(?:i am|i'm)\s+warning\s+you|last\s+warning|detention|"
    r"don't\s+(?:talk|sleep|disturb|make\s+noise)|"
    r"why\s+are\s+you\s+(?:not\s+)?(?:paying\s+attention|disturbing)|"
    r"this\s+is\s+not\s+a\s+playground)\b", re.I)
_RE_TECH_SETUP = re.compile(
    r"\b(can\s+(?:you|everyone|all of you)\s+(?:hear|see)\s+me|"
    r"is\s+my\s+(?:audio|mic|microphone|screen|video)\s+(?:working|ok|okay|clear|on|off)|"
    r"(?:mic|microphone|audio)\s+(?:check|test|working)|"
    r"(?:share|sharing)\s+(?:my\s+)?(?:screen|slides?)|"
    r"let\s+me\s+(?:share|start)\s+(?:the\s+)?(?:screen|recording)|"
    r"please\s+(?:mute|unmute)|everybody\s+(?:mute|unmute)|"
    r"(?:video|camera)\s+(?:on|off|working))\b", re.I)
_RE_CASUAL_BOUNDARY = re.compile(
    r"\b(good\s+(?:morning|afternoon|evening|day)|how\s+(?:are\s+you|is everyone)|"
    r"see\s+you\s+(?:next|tomorrow)|class\s+is\s+(?:dismissed|over|done)|"
    r"that\s+is\s+(?:all|it)\s+for\s+today|have\s+a\s+(?:good|nice|great)\s+(?:day|weekend))\b", re.I)
_RE_FILLER = re.compile(r"^\s*(okay\.?|ok\.?|um+\.?|uh+\.?|hmm+\.?|alright\.?|so+\.?|right\.?|yeah\.?|yep\.?)\s*$", re.I)
_INLINE_SCOLD = re.compile(
    r"\b(why\s+(?:are|were)\s+you\s+(?:sleeping|sleep|talking|chatting|not\s+listening)|"
    r"are\s+you\s+sleeping|stop\s+(?:talking|chatting|disturbing)|shut\s*up|"
    r"keep\s+(?:quiet|silent)|pay\s+attention|behave\s+yourself|"
    r"don't\s+(?:talk|sleep|disturb)|please\s+focus)\b[,.?!]?\s*", re.I)

_zsc = None
_gliner = None


def _classifier_models():
    global _zsc, _gliner
    with _model_lock:
        if _zsc is None:
            import torch
            from gliner import GLiNER
            from transformers import pipeline as hf_pipeline
            dev = _device()
            logger.info("Loading ModernBERT NLI classifier on %s...", dev)
            _zsc = hf_pipeline("zero-shot-classification", model="tasksource/ModernBERT-base-nli",
                               device=0 if dev == "cuda" else -1)
            logger.info("Loading GLiNER person-name detector...")
            _gliner = GLiNER.from_pretrained("urchade/gliner_medium-v2.1")
            if dev == "cuda":
                _gliner = _gliner.to("cuda")
    return _zsc, _gliner


def classify_rule(text: str, start: float, total_dur: float, boundary_sec: float) -> str | None:
    if not text or not text.strip():
        return "filler"
    if _RE_SCOLDING.search(text):
        return "scolding"
    if _RE_ATTENDANCE_STRONG.search(text):
        return "attendance"
    if _RE_TECH_SETUP.search(text):
        return "tech_setup"
    if (start < boundary_sec or start > total_dur - boundary_sec) and _RE_CASUAL_BOUNDARY.search(text):
        return "off_topic_boundary"
    if _RE_FILLER.match(text):
        return "filler"
    return None


def classify_all(segments: list[dict], total_dur: float, cfg: CleanerConfig, progress: Progress = _noop) -> list[dict]:
    zsc, gliner = _classifier_models()
    boundary_sec = cfg.boundary_window_min * 60
    classified = []
    for seg in segments:
        item = {**seg}
        label = classify_rule(item.get("text", ""), item["start"], total_dur, boundary_sec)
        item["label"], item["classifier"] = (label, "rule") if label else (None, None)
        classified.append(item)
    logger.info("Rule-classified: %d / %d segments", sum(s["label"] is not None for s in classified), len(classified))

    pending = [s for s in classified if s["label"] is None]
    if pending:
        logger.info("Running ModernBERT on %d ambiguous segments...", len(pending))
        progress(62, f"Classifying {len(pending)} segments…")
        results = zsc([str(s["text"])[:700] for s in pending], candidate_labels=CLASS_LABELS,
                      multi_label=False, batch_size=16)
        if isinstance(results, dict):
            results = [results]
        for seg, res in zip(pending, results):
            predicted = LABEL_TO_CATEGORY.get(res["labels"][0], "lecture")
            score = float(res["scores"][0])
            seg["zsc_label"], seg["zsc_confidence"] = res["labels"][0], round(score, 3)
            thr = cfg.thresholds.get(predicted, 1.01)
            seg["label"] = predicted if (predicted != "lecture" and score >= thr) else "lecture"
            seg["classifier"] = "ModernBERT"

    def person(text: str) -> bool:
        words = text.strip().split()
        if not words or len(words) > 5:
            return False
        try:
            return any(e.get("label", "").lower() == "person" for e in gliner.predict_entities(text, ["person"], threshold=0.35))
        except Exception:
            return False

    logger.info("Running GLiNER on short possible name call-outs...")
    progress(72, "Detecting attendance call-outs…")
    flags = [person(s["text"]) if (s["label"] in ("lecture", "attendance") and len(s.get("text", "").split()) <= 5
                                  and not _RE_FILLER.match(s.get("text", ""))) else False for s in classified]
    name_idxs = [i for i, f in enumerate(flags) if f]
    logger.info("GLiNER person-callout candidates: %d", len(name_idxs))

    for i in name_idxs:
        seg = classified[i]
        near_cue = any(_RE_ATTENDANCE_STRONG.search(s.get("text", "")) and abs(s["start"] - seg["start"]) <= 120 for s in classified)
        nearby = [j for j in name_idxs if abs(classified[j]["start"] - seg["start"]) <= 90]
        if near_cue or len(nearby) >= 3:
            seg["label"], seg["classifier"] = "attendance", "GLiNER+context"
            for other in classified:
                if (abs(other["start"] - seg["start"]) <= 12 and len(other.get("text", "").split()) <= 3
                        and _RE_ATTENDANCE_RESPONSE.match(other.get("text", ""))):
                    other["label"], other["classifier"] = "attendance", "attendance-context"
    return classified


def split_inline_scolding(segments: list[dict]) -> list[dict]:
    """Recover teaching content that follows a scolding phrase inside the same segment."""
    out = []
    for seg in segments:
        if seg["label"] != "scolding":
            out.append(seg)
            continue
        cleaned = _INLINE_SCOLD.sub("", seg["text"]).strip(" ,.!?")
        if len(cleaned.split()) >= 6:
            logger.info("Rescued lecture remainder: %r", cleaned[:70])
            out.append({**seg, "label": "lecture", "text": cleaned})
        else:
            out.append(seg)
    return out


# ═══════════════════════════════════════════════════════════════════════════
# Timeline
# ═══════════════════════════════════════════════════════════════════════════

def build_keep_segments(classified: list[dict], cfg: CleanerConfig, total_duration: float) -> list[tuple[float, float]]:
    raw = [(s["start"], s["end"]) for s in classified if s["label"] == "lecture"]
    if not raw:
        raise ValueError("No lecture segments survived — check the classification output (or loosen the thresholds).")
    pad = cfg.segment_padding_sec
    padded = sorted((max(0.0, s - pad), min(total_duration, e + pad)) for s, e in raw)
    merged = [list(padded[0])]
    for s, e in padded[1:]:
        if s - merged[-1][1] <= cfg.merge_gap_sec:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    return [(s, e) for s, e in merged if e - s >= cfg.min_segment_duration_sec]


def removal_summary(classified: list[dict], keep: list[tuple[float, float]], total: float) -> dict:
    """Removed sections (gaps between kept blocks) with the reasons found in each gap, plus totals."""
    removed, prev_end = [], 0.0

    def gap(a: float, b: float):
        if b - a > 0.5:
            labels = []
            for seg in classified:
                if seg["start"] >= a and seg["end"] <= b and seg["label"] not in labels:
                    labels.append(seg["label"])
            removed.append({"start": round(a, 2), "end": round(b, 2), "seconds": round(b - a, 1),
                            "reason": ", ".join(labels) if labels else "silence/vad"})

    for s, e in keep:
        gap(prev_end, s)
        prev_end = e
    gap(prev_end, total)
    kept = sum(e - s for s, e in keep)
    return {"removed_sections": removed, "kept_sec": round(kept, 2), "removed_sec": round(total - kept, 2),
            "original_sec": round(total, 2), "keep_blocks": len(keep),
            "percent_shorter": round((total - kept) / total * 100, 1) if total else 0}


def removal_log(classified: list[dict]) -> list[dict]:
    return [{"id": s["id"], "start": s["start"], "end": s["end"], "label": s["label"], "text": s["text"],
             "classifier": s.get("classifier"), "confidence": s.get("zsc_confidence")}
            for s in classified if s["label"] != "lecture"]


def apply_overrides(classified: list[dict], overrides: dict | None) -> list[dict]:
    """overrides = {"restore": [ids to keep as lecture], "remove": [ids to cut]} (the notebook's manual override)."""
    if not overrides:
        return classified
    restore, remove = set(overrides.get("restore", [])), set(overrides.get("remove", []))
    out = []
    for s in classified:
        if s["id"] in restore:
            s = {**s, "label": "lecture", "classifier": "manual"}
        elif s["id"] in remove:
            s = {**s, "label": "off_topic_boundary", "classifier": "manual"}
        out.append(s)
    return out


# ═══════════════════════════════════════════════════════════════════════════
# Cut & merge, audio, transcripts
# ═══════════════════════════════════════════════════════════════════════════

def cut_and_merge(video_path: str, keep: list[tuple[float, float]], out_path: str, cfg: CleanerConfig,
                  work_dir: Path, progress: Progress = _noop) -> None:
    tmp = work_dir / "_tmp_segs"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    encoders = _run(["ffmpeg", "-hide_banner", "-encoders"]).stdout
    gpu = cfg.use_gpu_encoding and "h264_nvenc" in encoders and _device() == "cuda"
    if cfg.use_gpu_encoding and not gpu:
        logger.info("NVENC unavailable here; encoding on the CPU.")
    logger.info("Cutting %d segments...", len(keep))

    clips = []
    for i, (start, end) in enumerate(keep):
        clip = str(tmp / f"seg_{i:05d}.mp4")
        base = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-ss", f"{start:.3f}", "-to", f"{end:.3f}", "-i", video_path]
        tail = ["-c:a", "aac", "-b:a", "128k", "-y", clip]
        res = None
        if gpu:
            res = _run(base + ["-c:v", "h264_nvenc", "-cq", str(cfg.video_crf), "-preset", "p4"] + tail)
            if res.returncode != 0:
                logger.info("GPU encoding failed for segment %d; retrying on CPU.", i)
                gpu = False
        if not gpu:
            res = _run(base + ["-c:v", "libx264", "-crf", str(cfg.video_crf), "-preset", "veryfast"] + tail)
        if res is None or res.returncode != 0:
            raise RuntimeError(f"Failed to encode segment {i}: {'' if res is None else res.stderr[-600:]}")
        clips.append(clip)
        if (i + 1) % 10 == 0 or i + 1 == len(keep):
            progress(5 + int(80 * (i + 1) / len(keep)), f"Encoding segment {i + 1} of {len(keep)}")

    list_file = tmp / "list.txt"
    list_file.write_text("".join(f"file '{os.path.abspath(c)}'\n" for c in clips), encoding="utf-8")
    res = _run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0",
                "-i", str(list_file), "-c", "copy", "-y", out_path])
    if res.returncode != 0:
        raise RuntimeError(f"Concatenation failed: {res.stderr[-800:]}")
    shutil.rmtree(tmp, ignore_errors=True)
    logger.info("Cleaned video saved (%.1f MB)", os.path.getsize(out_path) / 1e6)


def extract_clean_audio(video_path: str, out_path: str) -> None:
    r = _run(["ffmpeg", "-i", video_path, "-ar", "16000", "-ac", "1", "-vn", "-y", out_path])
    if r.returncode != 0:
        raise RuntimeError(f"Cleaned-audio extraction failed: {r.stderr[-400:]}")


def _remap(keep: list[tuple[float, float]]) -> list[tuple[float, float, float]]:
    out, t = [], 0.0
    for s, e in keep:
        out.append((s, e, t))
        t += e - s
    return out


def _orig_to_new(t: float, remap: list) -> float | None:
    for os_, oe, ns in remap:
        if os_ <= t <= oe:
            return round(ns + (t - os_), 3)
    return None


def write_transcripts(classified: list[dict], keep: list[tuple[float, float]], profile: dict,
                      orig_duration: float, txt_path: Path, json_path: Path) -> list[dict]:
    """Transcripts whose timestamps refer to the *cleaned* video. Returns the remapped segments."""
    remap = _remap(keep)
    kept_dur = sum(e - s for s, e in keep)
    lines = ["LECTURE TRANSCRIPT", "=" * 60,
             f"Original duration  : {fmt_time(orig_duration)}", f"Cleaned duration   : {fmt_time(kept_dur)}",
             f"Speaker profile    : {profile['voice_type'].upper()}  |  pitch {profile['median_pitch_hz']:.0f} Hz"
             f"  |  SNR {profile['snr_db']:.0f} dB  |  VAD threshold {profile['vad_threshold']}",
             "=" * 60, ""]
    segs = []
    for seg in classified:
        if seg["label"] != "lecture":
            continue
        ns, ne = _orig_to_new(seg["start"], remap), _orig_to_new(seg["end"], remap)
        if ns is None and ne is None:
            continue
        ns = ns or 0.0
        ne = ne or ns + (seg["end"] - seg["start"])
        lines += [f"[{fmt_time(ns)} -> {fmt_time(ne)}]", seg["text"], ""]
        words = []
        for w in seg.get("words", []):
            ws, we = _orig_to_new(w["start"], remap), _orig_to_new(w["end"], remap)
            if ws is not None:
                words.append({"word": w["word"], "start": ws, "end": we or ws + 0.1})
        segs.append({"start": ns, "end": ne, "text": seg["text"], "words": words})
    txt_path.write_text("\n".join(lines), encoding="utf-8")
    json_path.write_text(json.dumps({"speaker_profile": profile, "segments": segs}, ensure_ascii=False, indent=2), encoding="utf-8")
    return segs


def compress_video(src: str, dst: str, tmp_dir: Path, progress: Progress = _noop) -> dict:
    """The notebook's 'lowered the resolution: saved space' step — 300 kbps H.264 + 48 kbps AAC."""
    tmp = str(tmp_dir / "compressed_tmp.mp4")
    if os.path.exists(tmp):
        os.remove(tmp)
    progress(10, "Compressing video…")
    r = _run(["ffmpeg", "-y", "-i", src, "-map", "0:v:0", "-map", "0:a?", "-c:v", "libx264", "-b:v", "300k",
              "-preset", "veryfast", "-threads", "2", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "48k",
              "-movflags", "+faststart", tmp])
    if r.returncode != 0:
        raise RuntimeError(f"Compression failed: {r.stderr[-500:]}")
    dur = probe_video(tmp)["duration_sec"]
    if dur < 10:
        raise RuntimeError("Compressed output looks wrong (too short); the original was kept.")
    shutil.copy2(tmp, dst)
    os.remove(tmp)
    return {"size_mb": round(os.path.getsize(dst) / 1e6, 1), "duration_sec": dur}


# ═══════════════════════════════════════════════════════════════════════════
# Orchestration (workspace on disk)
# ═══════════════════════════════════════════════════════════════════════════

class Workspace:
    """One lecture = one folder: source video, caches, state.json, outputs."""

    def __init__(self, root: Path):
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)
        self.state_path = root / "state.json"

    @property
    def video(self) -> Path:
        return self.root / "source.mp4"

    def load(self) -> dict:
        if self.state_path.exists():
            return json.loads(self.state_path.read_text(encoding="utf-8"))
        return {}

    def save(self, state: dict) -> None:
        tmp = self.state_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self.state_path)

    def update(self, **kw) -> dict:
        st = self.load()
        st.update(kw)
        self.save(st)
        return st


def analyze(ws: Workspace, cfg: CleanerConfig, progress: Progress = _noop, force_transcribe: bool = False) -> dict:
    """Steps 1-7: everything up to (and including) the removal log. Cached audio/profile/transcript are reused."""
    state = ws.load()
    video = str(ws.video)
    progress(2, "Reading video…")
    info = probe_video(video)
    duration = info["duration_sec"]
    logger.info("Input: %.1f MB, %.2f min", info["size_mb"], duration / 60)

    sig = {"size": ws.video.stat().st_size, "mtime": ws.video.stat().st_mtime}
    audio_path = ws.root / "audio_16k.wav"
    meta_path = ws.root / "audio_meta.json"
    if not (audio_path.exists() and meta_path.exists() and json.loads(meta_path.read_text()) == sig):
        progress(5, "Extracting audio…")
        extract_audio(video, str(audio_path))
        meta_path.write_text(json.dumps(sig))
    else:
        logger.info("Reusing cached audio.")

    prof_path = ws.root / "speaker_profile_cache.json"
    cached = json.loads(prof_path.read_text()) if prof_path.exists() else {}
    if cached.get("sig") == sig and cached.get("min_silence") == cfg.min_silence_sec:
        profile = SpeakerProfile(**cached["profile"])
        logger.info("Reusing cached speaker profile.")
    else:
        progress(12, "Profiling the teacher's voice…")
        profile = profile_speaker(str(audio_path), cfg)
        prof_path.write_text(json.dumps({"sig": sig, "min_silence": cfg.min_silence_sec, "profile": asdict(profile)}))
    # manual VAD overrides (notebook tuning guide)
    if cfg.vad_threshold is not None:
        profile.vad_threshold = cfg.vad_threshold
    if cfg.speech_pad_ms is not None:
        profile.speech_pad_ms = cfg.speech_pad_ms

    tr_path = ws.root / "transcript_raw.json"
    tr_meta = {**sig, **cfg.transcription_key(), "vad": profile.vad_threshold, "pad": profile.speech_pad_ms,
               "min_silence_ms": profile.min_silence_ms}
    raw = None
    if tr_path.exists() and not force_transcribe:
        try:
            payload = json.loads(tr_path.read_text(encoding="utf-8"))
            if payload.get("meta") == tr_meta:
                raw = payload["segments"]
                profile.speaking_rate_wpm = payload.get("speaking_rate_wpm", 0.0)
                logger.info("Reusing cached transcript (%d segments).", len(raw))
        except Exception:
            raw = None
    if raw is None:
        progress(20, "Transcribing (this is the slow step)…")
        raw = transcribe(str(audio_path), cfg, profile, duration, progress)
        tr_path.write_text(json.dumps({"meta": tr_meta, "segments": raw, "speaking_rate_wpm": profile.speaking_rate_wpm},
                                      ensure_ascii=False), encoding="utf-8")

    progress(58, "Splitting mid-sentence pauses…")
    split = split_on_mid_sentence_pauses(raw, cfg.mid_sentence_pause_sec)
    classified = classify_all(split, duration, cfg, progress)
    classified = split_inline_scolding(classified)

    counts = Counter(s["label"] for s in classified)
    by_label = [{"label": lab, "segments": n, "minutes": round(sum(s["end"] - s["start"] for s in classified if s["label"] == lab) / 60, 2)}
                for lab, n in sorted(counts.items(), key=lambda x: -x[1])]
    keep = build_keep_segments(classified, cfg, duration)
    summary = removal_summary(classified, keep, duration)
    logger.info("Timeline: original %.1f min, kept %.1f min, removed %.1f min (%.0f%% shorter)",
                duration / 60, summary["kept_sec"] / 60, summary["removed_sec"] / 60, summary["percent_shorter"])

    state = ws.update(
        video_info=info, speaker_profile=asdict(profile), config=cfg.to_dict(), classified=classified,
        by_label=by_label, summary=summary, overrides=state.get("overrides", {"restore": [], "remove": []}),
        analyzed=True, rendered=False, outputs={},
    )
    progress(100, "Analysis complete")
    return state


def render(ws: Workspace, progress: Progress = _noop) -> dict:
    """Steps 8-10: apply any manual overrides, cut & merge, cleaned audio, remapped transcripts."""
    state = ws.load()
    if not state.get("analyzed"):
        raise RuntimeError("Run the analysis first.")
    cfg = CleanerConfig.from_dict(state["config"])
    info = state["video_info"]
    duration = info["duration_sec"]
    classified = apply_overrides(state["classified"], state.get("overrides"))
    keep = build_keep_segments(classified, cfg, duration)
    summary = removal_summary(classified, keep, duration)

    cleaned = ws.root / "lecture_cleaned.mp4"
    progress(3, "Cutting and merging the lecture…")
    cut_and_merge(str(ws.video), keep, str(cleaned), cfg, ws.root, progress)

    progress(88, "Extracting cleaned audio…")
    audio = ws.root / "lecture_cleaned_audio.wav"
    extract_clean_audio(str(cleaned), str(audio))

    progress(94, "Writing transcripts…")
    segs = write_transcripts(classified, keep, state["speaker_profile"], duration,
                             ws.root / "transcript.txt", ws.root / "transcript.json")
    (ws.root / "speaker_profile.json").write_text(json.dumps(state["speaker_profile"], indent=2), encoding="utf-8")
    log_lines = [f"[{fmt_time(s['start'])} -> {fmt_time(s['end'])}]  [{s['label'].upper():<22}]  {s['text'][:80]}"
                 for s in classified if s["label"] != "lecture"]
    (ws.root / "removed_segments.txt").write_text("\n".join(log_lines), encoding="utf-8")

    outputs = {name: (ws.root / name).exists() for name in
               ("lecture_cleaned.mp4", "lecture_cleaned_audio.wav", "transcript.txt", "transcript.json",
                "speaker_profile.json", "removed_segments.txt")}
    state = ws.update(summary=summary, rendered=True, outputs=outputs, transcript_segments=len(segs),
                      cleaned_info=probe_video(str(cleaned)))
    progress(100, "Done")
    return state
