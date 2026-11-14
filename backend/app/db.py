"""Database setup.

SQLite by default: a single file next to the app, no server to run.
Set DATABASE_URL (e.g. postgresql+psycopg://user:pass@host/db) to move to a
hosted database later; the models are plain SQLAlchemy and work on both.
"""

import os
from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import event
from sqlmodel import Session, SQLModel, create_engine

DEFAULT_DB = Path(__file__).resolve().parent.parent / "data" / "books.db"
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_DB}")

_is_sqlite = DATABASE_URL.startswith("sqlite")
if _is_sqlite and DATABASE_URL == f"sqlite:///{DEFAULT_DB}":
    DEFAULT_DB.parent.mkdir(parents=True, exist_ok=True)

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if _is_sqlite else {},
)

if _is_sqlite:

    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_conn, _):  # pragma: no cover - driver hook
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.execute("PRAGMA journal_mode=WAL")
        cur.close()


def init_db() -> None:
    from . import models  # noqa: F401  (register tables)

    # Creates missing tables only; it never alters existing ones. While this is a proof of concept
    # the schema changes freely: after a model change, delete data/books.db and run seed.py again.
    SQLModel.metadata.create_all(engine)


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session
