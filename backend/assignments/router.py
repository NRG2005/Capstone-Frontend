"""Assignment generator API. Mounted by backend/main.py under /api/assignment-generator."""
from fastapi import APIRouter

from .routers import assignments, ideas, uploads

router = APIRouter(tags=["assignment-generator"])
router.include_router(assignments.router)
router.include_router(ideas.router)
router.include_router(uploads.router)
