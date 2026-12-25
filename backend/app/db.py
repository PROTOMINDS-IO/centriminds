"""Database engine, sessions and startup migrations.

The engine is created lazily on first use. SQLite is configured for a small
multi-user server: WAL journaling (reads never wait for a write) with
synchronous=NORMAL (with WAL, a power cut can lose the last commits but
cannot corrupt the database), enforced foreign keys (SQLite leaves them off
by default) and a 5 s busy timeout so a brief lock waits instead of failing
the request.

Schema changes are Alembic migrations; `run_migrations()` applies any pending
ones before the app serves requests, so an update never needs a manual step.
It keeps a copy of the database from before, as there is no way back for one
that a newer version has changed: `check_database()` refuses it.
"""

from __future__ import annotations

import logging
import sqlite3
from collections.abc import Generator
from contextlib import closing
from datetime import UTC, datetime
from functools import cache, lru_cache
from pathlib import Path

from sqlalchemy import URL, create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from .backup import copy_database
from .config import BACKEND_DIR, ConfigError, get_settings

log = logging.getLogger(__name__)


def database_url(path: Path) -> URL:
    """The database file as a URL, whatever characters its path contains."""
    return URL.create("sqlite", database=str(path))


def make_engine(path: Path) -> Engine:
    """Engine for the database file, with the SQLite settings described above."""
    # Pooled connections move between threads (FastAPI runs sync endpoints in
    # a thread pool); sqlite3 refuses that unless check_same_thread is off.
    engine = create_engine(database_url(path), connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_conn, _record) -> None:
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA journal_mode=WAL")
        cur.execute("PRAGMA foreign_keys=ON")
        cur.execute("PRAGMA busy_timeout=5000")
        cur.execute("PRAGMA synchronous=NORMAL")
        cur.close()

    return engine


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    settings = get_settings()
    settings.ensure_dirs()
    return make_engine(settings.db_path)


@lru_cache(maxsize=1)
def _session_factory() -> sessionmaker[Session]:
    return sessionmaker(bind=get_engine(), expire_on_commit=False)


def open_session() -> Session:
    """A session of your own, for the command line; close it when done."""
    return _session_factory()()


def get_session() -> Generator[Session]:
    """FastAPI dependency: one session per request."""
    with open_session() as session:
        yield session


def run_migrations() -> None:
    """Apply pending Alembic migrations (idempotent; runs at startup)."""
    from alembic import command

    check_database()
    settings = get_settings()
    settings.ensure_dirs()
    revision = _revision(settings.db_path)
    if revision == _migrations()[0]:
        return
    if revision is not None:
        kept = settings.data_dir / f".pre-update-{datetime.now(UTC):%Y%m%dT%H%M%SZ}"
        kept.mkdir(exist_ok=True)
        copy_database(settings.db_path, kept / settings.db_path.name)
        log.info("Updating the database; a copy from before is in %s", kept)
    command.upgrade(_alembic_config(), "head")


def check_database() -> None:
    """Refuse a database this version cannot use, and say why in one line."""
    path = get_settings().db_path
    try:
        revision = _revision(path)
    except sqlite3.DatabaseError as exc:
        raise ConfigError(f"cannot read the database {path}: {exc}") from exc
    if revision is not None and revision not in _migrations():
        raise ConfigError(
            f"a newer version of CentriMinds has updated the data in {path.parent}, and this one "
            "cannot read it any more; use the newer version, or restore a backup from before"
        )


def _revision(path: Path) -> str | None:
    """The migration a database is at; None where there is none yet."""
    if not path.is_file():
        return None
    with closing(sqlite3.connect(path)) as con:
        if not con.execute("SELECT 1 FROM sqlite_master WHERE name = 'alembic_version'").fetchone():
            return None
        row = con.execute("SELECT version_num FROM alembic_version").fetchone()
    return row and row[0]


def _alembic_config():
    from alembic.config import Config

    cfg = Config(BACKEND_DIR / "alembic.ini")
    # The file names the folder relative to backend/, where the alembic command
    # is run; the app can be started from anywhere. (Doubled: a config value.)
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic").replace("%", "%%"))
    cfg.attributes["configure_logger"] = False  # keep the app's logging (see alembic/env.py)
    return cfg


@cache
def _migrations() -> list[str]:
    """Every migration this version knows, the newest first."""
    from alembic.script import ScriptDirectory

    scripts = ScriptDirectory.from_config(_alembic_config())
    return [script.revision for script in scripts.walk_revisions()]


def reset_engine_cache() -> None:
    """Forget the cached engine so settings changes take effect (tests)."""
    _session_factory.cache_clear()
    get_engine.cache_clear()
