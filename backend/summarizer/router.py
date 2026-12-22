"""Lecture summarizer API (mounted under /api/summarizer).

    POST   /workspaces                      upload a lecture video, start the analysis (and the render unless review=true)
    GET    /workspaces                      previous runs
    GET    /workspaces/{id}                 state: stats, speaker profile, removal log, outputs, topics
    POST   /workspaces/{id}/overrides       restore / force-remove segments before rendering (manual override)
    POST   /workspaces/{id}/render          cut & merge, cleaned audio, remapped transcripts
    POST   /workspaces/{id}/reanalyze       re-run the classifier with new settings (transcript is cached)
    POST   /workspaces/{id}/compress        low-bitrate copy of the cleaned video
    POST   /workspaces/{id}/topics          7-15 minute topic segmentation of the transcript (Ollama)
    POST   /workspaces/{id}/publish         add the transcript to a course knowledge base
    GET    /workspaces/{id}/files/{name}    stream / download any output
    GET    /jobs/{job_id}[/events]          job snapshot / live progress (SSE)
"""
from __future__ import annotations

import json
import logging
import shutil
import threading
import time
import uuid
from pathlib import Path
from typing import Optional

import requests
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from ..jobs import manager as job_manager, sse_events
from ..settings import SUMMARIZER_DIR
from . import cleaner
from .config import CleanerConfig, runtime_info

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/summarizer", tags=["lecture-summarizer"])

ROOT = SUMMARIZER_DIR / "workspaces"
ROOT.mkdir(parents=True, exist_ok=True)

_gpu_lock = threading.Lock()   # the classifier / Whisper models are heavy: one analysis at a time
ALLOWED_FILES = {
    "lecture_cleaned.mp4": "video/mp4", "lecture_cleaned_compressed.mp4": "video/mp4", "source.mp4": "video/mp4",
    "lecture_cleaned_audio.wav": "audio/wav", "transcript.txt": "text/plain", "transcript.json": "application/json",
    "speaker_profile.json": "application/json", "removed_segments.txt": "text/plain",
    "topics.txt": "text/plain", "topics.json": "application/json",
}


def _ws(wid: str) -> cleaner.Workspace:
    if not wid.isalnum() or not (ROOT / wid).is_dir():
        raise HTTPException(404, f"Unknown lecture {wid}")
    return cleaner.Workspace(ROOT / wid)


# ───────────────────────────── status ─────────────────────────────

@router.get("/status")
def status():
    info = runtime_info()
    from .topics import RAGOptimizedTranscriptAnalyzer
    a = RAGOptimizedTranscriptAnalyzer()
    ollama = {"reachable": False, "model": a.model, "model_available": False, "base_url": a.base_url, "models": []}
    try:
        r = requests.get(f"{a.base_url}/api/tags", timeout=3)
        if r.ok:
            names = [m["name"] for m in r.json().get("models", [])]
            ollama.update(reachable=True, models=names, model_available=a.model in names)
    except Exception:
        pass
    return {"runtime": info, "ollama": ollama, "defaults": CleanerConfig().to_dict()}


# ───────────────────────────── workspaces ─────────────────────────────

def _public(ws: cleaner.Workspace, full: bool = True) -> dict:
    st = ws.load()
    classified = cleaner.apply_overrides(st.get("classified", []), st.get("overrides"))
    out = {
        "id": ws.root.name, "name": st.get("name", ws.root.name), "created_at": st.get("created_at"),
        "analyzed": st.get("analyzed", False), "rendered": st.get("rendered", False),
        "video_info": st.get("video_info"), "cleaned_info": st.get("cleaned_info"),
        "speaker_profile": st.get("speaker_profile"), "config": st.get("config"),
        "summary": None, "by_label": st.get("by_label"), "outputs": {k: (ws.root / k).exists() for k in ALLOWED_FILES},
        "overrides": st.get("overrides", {"restore": [], "remove": []}), "has_topics": (ws.root / "topics.json").exists(),
        "review": st.get("review", False),
    }
    if st.get("analyzed"):
        cfg = CleanerConfig.from_dict(st["config"])
        try:
            keep = cleaner.build_keep_segments(classified, cfg, st["video_info"]["duration_sec"])
            out["summary"] = cleaner.removal_summary(classified, keep, st["video_info"]["duration_sec"])
        except ValueError as e:
            out["summary"] = st.get("summary")
            out["warning"] = str(e)
        if full:
            out["removal_log"] = cleaner.removal_log(classified)
            out["lecture_segments"] = sum(1 for s in classified if s["label"] == "lecture")
            out["total_segments"] = len(classified)
    if full and (ws.root / "topics.json").exists():
        out["topics"] = json.loads((ws.root / "topics.json").read_text(encoding="utf-8"))
    return out


@router.get("/workspaces")
def list_workspaces():
    items = []
    for d in sorted(ROOT.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
        if d.is_dir() and (d / "state.json").exists():
            items.append(_public(cleaner.Workspace(d), full=False))
    return items


def _progress_scaled(job, lo: int, hi: int):
    return lambda pct, msg: job.set_progress(lo + int((hi - lo) * pct / 100), msg)


def _analyze_job(job, wid: str, cfg_dict: dict, auto_render: bool, force_transcribe: bool = False):
    ws = cleaner.Workspace(ROOT / wid)
    cfg = CleanerConfig.from_dict(cfg_dict)
    with _gpu_lock:
        cleaner.analyze(ws, cfg, _progress_scaled(job, 0, 60 if auto_render else 100), force_transcribe)
    if auto_render:
        cleaner.render(ws, _progress_scaled(job, 60, 100))
    return {"workspace_id": wid}


@router.post("/workspaces")
async def create_workspace(file: UploadFile = File(...), settings: str = Form("{}"), review: bool = Form(False)):
    """Upload a lecture video and start cleaning it. With review=true the run stops after analysis so
    the removal log can be checked (and segments restored) before the video is cut."""
    try:
        cfg_dict = json.loads(settings or "{}")
    except json.JSONDecodeError:
        raise HTTPException(400, "settings must be JSON")
    cfg = CleanerConfig.from_dict(cfg_dict)

    wid = uuid.uuid4().hex[:10]
    ws = cleaner.Workspace(ROOT / wid)
    with open(ws.video, "wb") as out:
        shutil.copyfileobj(file.file, out, length=8 * 1024 * 1024)
    try:
        cleaner.probe_video(str(ws.video))
    except Exception as e:
        shutil.rmtree(ws.root, ignore_errors=True)
        raise HTTPException(400, f"That does not look like a video file: {e}")
    ws.update(name=Path(file.filename or "lecture").stem, created_at=time.time(), review=review,
              config=cfg.to_dict(), overrides={"restore": [], "remove": []})
    job = job_manager.submit(wid, "summarizer-analyze", _analyze_job, wid, cfg.to_dict(), not review)
    return {"workspace_id": wid, "job_id": job.id}


@router.get("/workspaces/{wid}")
def get_workspace(wid: str):
    return _public(_ws(wid))


@router.delete("/workspaces/{wid}")
def delete_workspace(wid: str):
    _ws(wid)
    shutil.rmtree(ROOT / wid, ignore_errors=True)
    return {"ok": True}


class OverridesBody(BaseModel):
    restore: list[int] = []
    remove: list[int] = []


@router.post("/workspaces/{wid}/overrides")
def set_overrides(wid: str, body: OverridesBody):
    ws = _ws(wid)
    if not ws.load().get("analyzed"):
        raise HTTPException(409, "Analysis has not finished yet")
    ws.update(overrides={"restore": sorted(set(body.restore)), "remove": sorted(set(body.remove)), }, rendered=False)
    return _public(ws)


@router.get("/workspaces/{wid}/segments")
def list_segments(wid: str, label: str = "lecture", limit: int = 2000):
    """Transcript segments with their (override-applied) label — lets the UI cut a segment that was kept."""
    ws = _ws(wid)
    st = ws.load()
    if not st.get("analyzed"):
        raise HTTPException(409, "Analysis has not finished yet")
    segs = cleaner.apply_overrides(st["classified"], st.get("overrides"))
    return [{"id": x["id"], "start": x["start"], "end": x["end"], "label": x["label"], "text": x["text"]}
            for x in segs if label == "all" or x["label"] == label][:limit]


@router.post("/workspaces/{wid}/render")
def render_workspace(wid: str):
    ws = _ws(wid)
    if not ws.load().get("analyzed"):
        raise HTTPException(409, "Analysis has not finished yet")
    job = job_manager.submit(wid, "summarizer-render", lambda job, w: cleaner.render(cleaner.Workspace(ROOT / w), job.set_progress), wid)
    return {"job_id": job.id}


class ReanalyzeBody(BaseModel):
    settings: dict = {}
    retranscribe: bool = False
    review: bool = True


@router.post("/workspaces/{wid}/reanalyze")
def reanalyze(wid: str, body: ReanalyzeBody):
    ws = _ws(wid)
    cfg = CleanerConfig.from_dict({**ws.load().get("config", {}), **body.settings})
    ws.update(config=cfg.to_dict(), review=body.review, overrides={"restore": [], "remove": []}, rendered=False)
    job = job_manager.submit(wid, "summarizer-analyze", _analyze_job, wid, cfg.to_dict(), not body.review, body.retranscribe)
    return {"job_id": job.id}


def _compress_job(job, wid: str):
    ws = cleaner.Workspace(ROOT / wid)
    src = ws.root / "lecture_cleaned.mp4"
    if not src.exists():
        raise RuntimeError("Render the cleaned video first.")
    return cleaner.compress_video(str(src), str(ws.root / "lecture_cleaned_compressed.mp4"), ws.root, job.set_progress)


@router.post("/workspaces/{wid}/compress")
def compress(wid: str):
    _ws(wid)
    return {"job_id": job_manager.submit(wid, "summarizer-compress", _compress_job, wid).id}


# ───────────────────────────── topics ─────────────────────────────

class TopicsBody(BaseModel):
    model: Optional[str] = None
    base_url: Optional[str] = None


def transcript_for_topics(ws: cleaner.Workspace) -> str:
    """The cleaned transcript in the `[H:MM:SS - H:MM:SS] text` form the topic analyzer reads."""
    data = json.loads((ws.root / "transcript.json").read_text(encoding="utf-8"))

    def hms(t: float) -> str:
        t = int(t)
        return f"{t // 3600}:{t % 3600 // 60:02d}:{t % 60:02d}"

    return "\n".join(f"[{hms(s['start'])} - {hms(s['end'])}] {s['text']}" for s in data["segments"])


def _topics_job(job, wid: str, model: Optional[str], base_url: Optional[str]):
    from .topics import RAGOptimizedTranscriptAnalyzer
    ws = cleaner.Workspace(ROOT / wid)
    if not (ws.root / "transcript.json").exists():
        raise RuntimeError("Render the cleaned lecture first — topics are generated from its transcript.")
    job.set_progress(5, "Preparing transcript…")
    analyzer = RAGOptimizedTranscriptAnalyzer(model=model, base_url=base_url)
    job.set_progress(10, f"Segmenting topics with {analyzer.model} (this can take several minutes)…")
    result = analyzer.analyze_transcript_text(transcript_for_topics(ws), "transcript.txt", str(ws.root))
    if not result:
        raise RuntimeError(f"Topic analysis failed — is Ollama running at {analyzer.base_url} with the '{analyzer.model}' model pulled?")
    topics = [{"name": t["name"], "start": t["start_time"], "end": t["end_time"], "minutes": t["duration_minutes"],
               "balanced": bool(t.get("balanced"))} for t in result["predicted_topics"]]
    payload = {"model": result["model_used"], "seconds": round(result["processing_time"], 1), "topics": topics}
    (ws.root / "topics.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    (ws.root / "topics.txt").write_text(result["final_topic_list"], encoding="utf-8")
    return payload


@router.post("/workspaces/{wid}/topics")
def generate_topics(wid: str, body: TopicsBody):
    ws = _ws(wid)
    if not (ws.root / "transcript.json").exists():
        raise HTTPException(409, "Render the cleaned lecture first")
    return {"job_id": job_manager.submit(wid, "summarizer-topics", _topics_job, wid, body.model, body.base_url).id}


# ───────────────────────────── knowledge base ─────────────────────────────

class PublishBody(BaseModel):
    course_id: str = "responsible_ai"
    doc_type: str = "transcript"
    title: Optional[str] = None


@router.post("/workspaces/{wid}/publish")
def publish_transcript(wid: str, body: PublishBody):
    """Add the cleaned transcript to a course's knowledge base so the chatbot can answer from it."""
    ws = _ws(wid)
    path = ws.root / "transcript.txt"
    if not path.exists():
        raise HTTPException(409, "Render the cleaned lecture first")
    from ..rag.router import rag
    res = rag().add_document(course_id=body.course_id, doc_type=body.doc_type, content=path.read_text(encoding="utf-8"),
                             title=body.title or f"{ws.load().get('name', wid)} (cleaned transcript)", uploaded_by="lecture-summarizer")
    if res.get("status") != "success":
        raise HTTPException(502, f"Knowledge base rejected the transcript: {res.get('error', 'unknown error')}")
    return {"ok": True, "chunks": res.get("chunks_created", 0), "course_id": body.course_id, "doc_type": body.doc_type}


# ───────────────────────────── files & jobs ─────────────────────────────

@router.get("/workspaces/{wid}/files/{name}")
def get_file(wid: str, name: str, download: bool = False):
    ws = _ws(wid)
    if name not in ALLOWED_FILES or not (ws.root / name).exists():
        raise HTTPException(404, "File not available")
    return FileResponse(ws.root / name, media_type=ALLOWED_FILES[name],
                        filename=f"{ws.load().get('name', wid)}_{name}" if download else None)


@router.get("/jobs/{job_id}")
def job_snapshot(job_id: str):
    job = job_manager.get(job_id)
    if not job:
        raise HTTPException(404, f"Unknown job {job_id}")
    return job.snapshot()


@router.get("/jobs/{job_id}/events")
async def job_events(job_id: str):
    job = job_manager.get(job_id)
    if not job:
        raise HTTPException(404, f"Unknown job {job_id}")
    return sse_events(job)
