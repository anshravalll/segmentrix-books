"""Database setup.

SQLite by default: a single file next to the app, no server to run.
Set DATABASE_URL (e.g. postgresql+psycopg://user:pass@host/db) to move to a
hosted database later; the models are plain SQLAlchemy and work on both.
"""

import os
from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import event, inspect, text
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

    SQLModel.metadata.create_all(engine)
    _add_missing_columns()


# Columns added after the first release. create_all() makes new tables but never alters existing
# ones, so a database created earlier gets these added on start-up. Add new columns here until
# the app moves to Alembic migrations.
_ADDED_COLUMNS = {
    "invoice": {"notes_title": "VARCHAR NOT NULL DEFAULT ''"},
}


def _add_missing_columns() -> None:
    insp = inspect(engine)
    with engine.begin() as conn:
        for table, columns in _ADDED_COLUMNS.items():
            if not insp.has_table(table):
                continue
            have = {c["name"] for c in insp.get_columns(table)}
            for name, ddl in columns.items():
                if name not in have:
                    conn.execute(text(f'ALTER TABLE "{table}" ADD COLUMN {name} {ddl}'))


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session
