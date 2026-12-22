"""Pydantic request/response schemas."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

Difficulty = Literal["banana", "orange", "jackfruit"]
WebSearchMode = Literal["always", "auto"]


class GenerateRequest(BaseModel):
    prompt: str = Field(min_length=5)
    difficulty: Difficulty = "orange"
    llm_allowed: bool = True
    web_search: WebSearchMode = "auto"
    doc_ids: list[int] = []


class RefineRequest(BaseModel):
    message: str = Field(min_length=2)


class IdeasRequest(BaseModel):
    prompt: str = Field(min_length=5)
    difficulty: Difficulty | None = None
    web_search: WebSearchMode = "auto"
    doc_ids: list[int] = []


class IdeaCard(BaseModel):
    title: str
    concept: str
    difficulty_fit: str
    llm_resistance: str
    suggested_prompt: str


class IdeasResponse(BaseModel):
    ideas: list[IdeaCard]
    used_web_search: bool = False


class UploadResponse(BaseModel):
    id: int
    filename: str
    n_pages: int


class VersionOut(BaseModel):
    id: int
    version_no: int
    assignment_md: str
    solution_md: str
    has_notebook: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class MessageOut(BaseModel):
    id: int
    role: str
    content: str
    created_at: datetime

    model_config = {"from_attributes": True}


class AssignmentOut(BaseModel):
    id: int
    title: str
    prompt: str
    difficulty: str
    llm_allowed: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AssignmentDetail(AssignmentOut):
    versions: list[VersionOut] = []
    messages: list[MessageOut] = []
