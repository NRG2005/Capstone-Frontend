"""Chatbot engine state: builds the LangGraph once and exposes it to the REST and WebSocket layers."""
from __future__ import annotations

import logging
import threading
from pathlib import Path

from .graph import create_chatbot_graph
from .utils import calculate_score

logger = logging.getLogger(__name__)

DATA_DIR = Path(__file__).resolve().parent / "data"
MCQ_FILE = DATA_DIR / "responsible_ai_mcq.json"


def _opt(name: str) -> str | None:
    p = DATA_DIR / name
    return str(p) if p.exists() else None


class Chatbot:
    def __init__(self):
        self.graph = None
        self.mcq_context = None
        self.mcq_data = None
        self.rag_client = None
        self.score_info = None
        self._lock = threading.Lock()

    @property
    def ready(self) -> bool:
        return self.graph is not None

    def ensure_ready(self) -> bool:
        if self.graph is not None:
            return True
        with self._lock:
            if self.graph is None:
                return self._init()
        return self.graph is not None

    def reload(self) -> bool:
        with self._lock:
            self.graph = None
            return self._init()

    def _init(self) -> bool:
        if not MCQ_FILE.exists():
            logger.error("MCQ file not found: %s", MCQ_FILE)
            return False
        logger.info("Initialising chatbot (MCQ: %s)", MCQ_FILE.name)
        self.graph, self.mcq_context, self.mcq_data, self.rag_client = create_chatbot_graph(
            str(MCQ_FILE), _opt("ipcvtranscript.txt"), _opt("ipcvtb.txt"))
        self.score_info = calculate_score(self.mcq_data)
        quiz = self.mcq_data.get("quiz", {})
        logger.info("Chatbot ready — %s · score %s/%s", quiz.get("course_code", "?"),
                    self.score_info["correct"], self.score_info["total"])
        return True


chatbot = Chatbot()
