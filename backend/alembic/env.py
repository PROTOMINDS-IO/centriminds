"""Alembic environment — wired to the CentriMinds ORM metadata.

Key design choices:
- The database is the app's own (the path from its settings, the URL from
  db.py), so there is exactly one source of truth for where it is.
- All models are imported here so Alembic can diff the full metadata.
- `run_migrations_online` is the only relevant path; `run_migrations_offline`
  is kept for completeness but not used in production.
"""

from __future__ import annotations

import os
import sys
from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, pool

# Make sure the app package is importable when Alembic is invoked from the
# backend/ directory (e.g. `alembic upgrade head`).
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

# Importing the models populates Base.metadata.
from app.config import get_settings
from app.db import database_url
from app.models import Base

config = context.config

# Logging comes from alembic.ini only on the command line. At app startup
# (db.run_migrations) the app's logging stays: fileConfig would reset the root
# logger to alembic.ini's WARN level and handler, and without
# disable_existing_loggers=False it would also silence uvicorn's loggers.
if config.config_file_name is not None and config.attributes.get("configure_logger", True):
    fileConfig(config.config_file_name, disable_existing_loggers=False)

settings = get_settings()
settings.ensure_dirs()
url = database_url(settings.db_path)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Generate SQL without a live connection (useful for review/CI diffs)."""
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        render_as_batch=True,  # required for SQLite ALTER TABLE support
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations against a live database connection, all of them in one
    transaction: one that fails leaves the database as it was."""
    # autocommit=False: Python's driver otherwise leaves DDL out of transactions.
    engine = create_engine(url, poolclass=pool.NullPool, connect_args={"autocommit": False})
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            render_as_batch=True,  # required for SQLite ALTER TABLE support
            transactional_ddl=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
