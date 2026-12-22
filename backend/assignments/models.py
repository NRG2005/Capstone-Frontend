"""ORM models. PipelineState checkpoints are stored as JSON per version."""
from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Assignment(Base):
    __tablename__ = "assignments"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(300), default="Untitled assignment")
    prompt: Mapped[str] = mapped_column(Text)               # original teacher prompt
    difficulty: Mapped[str] = mapped_column(String(20))     # banana | orange | jackfruit
    llm_allowed: Mapped[bool] = mapped_column(default=True)
    web_search: Mapped[str] = mapped_column(String(10), default="auto")  # always | auto
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    versions: Mapped[list["AssignmentVersion"]] = relationship(
        back_populates="assignment", cascade="all, delete-orphan",
        order_by="AssignmentVersion.version_no",
    )
    messages: Mapped[list["ChatMessage"]] = relationship(
        back_populates="assignment", cascade="all, delete-orphan",
        order_by="ChatMessage.id",
    )
    docs: Mapped[list["UploadedDoc"]] = relationship(back_populates="assignment")


class AssignmentVersion(Base):
    __tablename__ = "assignment_versions"

    id: Mapped[int] = mapped_column(primary_key=True)
    assignment_id: Mapped[int] = mapped_column(ForeignKey("assignments.id"))
    version_no: Mapped[int] = mapped_column(Integer, default=1)
    assignment_md: Mapped[str] = mapped_column(Text, default="")
    solution_md: Mapped[str] = mapped_column(Text, default="")
    notebook_json: Mapped[str | None] = mapped_column(Text, nullable=True)  # .ipynb if notebook-flavored
    pipeline_state: Mapped[dict] = mapped_column(JSON, default=dict)  # checkpointed PipelineState
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    assignment: Mapped[Assignment] = relationship(back_populates="versions")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    assignment_id: Mapped[int] = mapped_column(ForeignKey("assignments.id"))
    role: Mapped[str] = mapped_column(String(10))  # teacher | system
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    assignment: Mapped[Assignment] = relationship(back_populates="messages")


class UploadedDoc(Base):
    __tablename__ = "uploaded_docs"

    id: Mapped[int] = mapped_column(primary_key=True)
    assignment_id: Mapped[int | None] = mapped_column(
        ForeignKey("assignments.id"), nullable=True  # docs upload before assignment exists
    )
    filename: Mapped[str] = mapped_column(String(300))
    stored_path: Mapped[str] = mapped_column(String(500))
    n_pages: Mapped[int] = mapped_column(Integer, default=0)
    digest: Mapped[str] = mapped_column(Text, default="")  # cached course digest
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    assignment: Mapped[Assignment | None] = relationship(back_populates="docs")
    chunks: Mapped[list["DocChunk"]] = relationship(
        back_populates="doc", cascade="all, delete-orphan"
    )


class DocChunk(Base):
    __tablename__ = "doc_chunks"

    id: Mapped[int] = mapped_column(primary_key=True)  # rowid shared with vec_chunks
    doc_id: Mapped[int] = mapped_column(ForeignKey("uploaded_docs.id"))
    seq: Mapped[int] = mapped_column(Integer)
    content: Mapped[str] = mapped_column(Text)

    doc: Mapped[UploadedDoc] = relationship(back_populates="chunks")
