"""AV summary generator API. Mounted by backend/main.py under /api/av."""
from fastapi import APIRouter

from .routes import common, full, slides, topic

router = APIRouter(tags=["av-summary"])
router.include_router(common.router)
router.include_router(full.router)
router.include_router(slides.router)
router.include_router(topic.router)
