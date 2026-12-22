"""Stores the student's latest MCQ responses so the chatbot can discuss real quiz results."""
from __future__ import annotations

import json
import logging
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request

logger = logging.getLogger(__name__)
router = APIRouter(tags=["mcq"])

MCQ_DATA_FILE = Path(__file__).resolve().parent.parent / "chatbot" / "data" / "responsible_ai_mcq.json"


@router.post("/save-mcq-responses")
async def save_mcq_responses(request: Request):
    """Overwrite the stored quiz with the latest responses from the web app."""
    try:
        data = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON")
    if not data or "quiz" not in data:
        raise HTTPException(status_code=400, detail="Invalid data format")
    quiz = data["quiz"]
    if "course_code" not in quiz:
        raise HTTPException(status_code=400, detail="Missing course_code")

    MCQ_DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    MCQ_DATA_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")

    questions = quiz.get("questions", [])
    answered = [q for q in questions if q.get("student_response") is not None]
    correct = sum(1 for q in questions if q.get("student_response") == q.get("correct_response"))
    incorrect_ids = [q.get("id") for q in answered if q.get("student_response") != q.get("correct_response")]
    percentage = round(correct / len(answered) * 100) if answered else 0
    logger.info("MCQ saved: %s — %d/%d correct", quiz.get("course_code"), correct, len(answered))
    return {
        "success": True,
        "message": "MCQ responses saved successfully",
        "file": str(MCQ_DATA_FILE.name),
        "course_code": quiz.get("course_code"),
        "total_questions": len(questions),
        "answered": len(answered),
        "score": correct,
        "percentage": percentage,
        "incorrect_questions": incorrect_ids,
    }


@router.get("/get-latest-mcq")
def get_latest_mcq():
    if not MCQ_DATA_FILE.exists():
        raise HTTPException(status_code=404, detail="No MCQ data found")
    return json.loads(MCQ_DATA_FILE.read_text(encoding="utf-8"))
