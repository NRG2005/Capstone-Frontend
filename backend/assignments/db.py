"""SQLite setup: SQLAlchemy ORM + sqlite-vec extension in one app.db.

WAL mode + busy timeout from day one. Production path for multi-teacher
deployments is Postgres + pgvector (like-for-like swap of this module).
"""
import sqlite3

import sqlite_vec
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings

engine = create_engine(
    f"sqlite:///{settings.db_path}",
    connect_args={"check_same_thread": False, "timeout": 30},
)


@event.listens_for(engine, "connect")
def _on_connect(dbapi_conn: sqlite3.Connection, _record) -> None:
    dbapi_conn.enable_load_extension(True)
    sqlite_vec.load(dbapi_conn)
    dbapi_conn.enable_load_extension(False)
    cur = dbapi_conn.cursor()
    cur.execute("PRAGMA journal_mode=WAL")
    cur.execute("PRAGMA busy_timeout=30000")
    cur.execute("PRAGMA foreign_keys=ON")
    cur.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from . import models  # noqa: F401  (register ORM tables)

    Base.metadata.create_all(engine)
    # Virtual table for chunk embeddings (bge-small = 384 dims), kept in the
    # same file as the relational tables. rowid links to doc_chunks.id.
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "CREATE VIRTUAL TABLE IF NOT EXISTS vec_chunks "
            "USING vec0(embedding float[384])"
        )


def vec_upsert(db: Session, chunk_id: int, embedding: list[float]) -> None:
    # vec0 virtual tables don't support INSERT OR REPLACE — delete first.
    db.execute(text("DELETE FROM vec_chunks WHERE rowid = :id"), {"id": chunk_id})
    db.execute(
        text("INSERT INTO vec_chunks(rowid, embedding) VALUES (:id, :emb)"),
        {"id": chunk_id, "emb": sqlite_vec.serialize_float32(embedding)},
    )


def vec_search(db: Session, embedding: list[float], top_k: int) -> list[tuple[int, float]]:
    """Return [(chunk_id, distance)] nearest neighbours."""
    rows = db.execute(
        text(
            "SELECT rowid, distance FROM vec_chunks "
            "WHERE embedding MATCH :emb AND k = :k ORDER BY distance"
        ),
        {"emb": sqlite_vec.serialize_float32(embedding), "k": top_k},
    ).fetchall()
    return [(r[0], r[1]) for r in rows]
