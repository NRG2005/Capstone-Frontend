"""Single source of truth for paths and environment.

Every module reads its configuration from the ONE `.env` file in the repository
root (see `.env.example`). Importing this module loads that file exactly once.
"""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")


def _path(env_name: str, default: Path) -> Path:
    raw = os.getenv(env_name, "").strip()
    p = Path(raw).expanduser() if raw else default
    return p if p.is_absolute() else (ROOT_DIR / p)


# Runtime data (never committed): databases, uploads, generated videos, job state.
DATA_DIR = _path("DATA_DIR", ROOT_DIR / "data")
UPLOADS_DIR = DATA_DIR / "uploads"          # RAG / course documents uploaded from the portal
AV_DIR = DATA_DIR / "av_summary"            # AV summary sessions, corpus, outputs
ASSIGNMENTS_DIR = DATA_DIR / "assignments"  # assignment generator sqlite db + uploaded refs
SUMMARIZER_DIR = DATA_DIR / "summarizer"    # lecture summarizer jobs and outputs

# Model weights (never committed — the teacher's voice is a real person's voice).
MODELS_DIR = _path("MODELS_DIR", ROOT_DIR / "models")
TEACHER_VOICE_DIR = _path("TEACHER_VOICE_DIR", MODELS_DIR / "teacher_voice")

FRONTEND_DIR = ROOT_DIR / "frontend"
FRONTEND_DIST = FRONTEND_DIR / "dist"
FRONTEND_PUBLIC = FRONTEND_DIR / "public"

for _d in (DATA_DIR, UPLOADS_DIR, AV_DIR, ASSIGNMENTS_DIR, SUMMARIZER_DIR):
    _d.mkdir(parents=True, exist_ok=True)


def env_bool(name: str, default: bool = False) -> bool:
    v = os.getenv(name)
    if v is None:
        return default
    return v.strip().lower() in {"1", "true", "yes", "on"}
