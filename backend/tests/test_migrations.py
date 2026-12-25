"""Startup migrations: a fresh database upgrades to head, an older one keeps
its data and leaves a copy of itself, the migrated schema is the one the ORM
models describe, and migrating at startup keeps the app's loggers."""

from __future__ import annotations

import json
import logging
import sqlite3
from contextlib import closing
from datetime import datetime

import pytest
import sqlalchemy as sa
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient

from app.config import ConfigError, get_settings
from app.db import _alembic_config, make_engine, reset_engine_cache, run_migrations
from app.main import app
from app.models import Base

from .conftest import _synthetic_odx, decanter_document

HEAD = "0003"


@pytest.fixture
def data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    get_settings.cache_clear()
    reset_engine_cache()
    yield tmp_path
    get_settings.cache_clear()
    reset_engine_cache()


def _query(path, sql, *values):
    with closing(sqlite3.connect(path)) as con, con:
        return con.execute(sql, values).fetchall()


def test_fresh_db_upgrades_to_head(data_dir):
    run_migrations()
    tables = _query(data_dir / "app.db", "SELECT name FROM sqlite_master WHERE type='table'")
    assert {name for (name,) in tables} == set(Base.metadata.tables) | {"alembic_version"}
    assert _query(data_dir / "app.db", "SELECT version_num FROM alembic_version") == [(HEAD,)]
    assert not list(data_dir.glob(".pre-update-*"))  # there was nothing to keep


def test_a_stopped_app_leaves_all_of_its_data_in_one_file(data_dir):
    with TestClient(app) as client:
        assert client.get("/api/config").json()["first_run"] is True
        assert (data_dir / "app.db-wal").exists()
    assert [path.name for path in data_dir.glob("app.db*")] == ["app.db"]


@pytest.fixture
def first_schema(data_dir):
    """Data as version 0.1.0 left it: an .odx export, analysed twice, a CSV
    table and a project whose file is gone."""
    get_settings().ensure_dirs()
    command.upgrade(_alembic_config(), "0001")
    (data_dir / "odx" / "1.odx").write_bytes(_synthetic_odx())
    (data_dir / "odx" / "2.odx").write_text("rpm,0,1\n600,0.1,0.2\n")
    runs = [
        {
            "id": id_,
            "project_id": 1,
            "type": "physics",
            "params_json": json.dumps({"inputs_hash": f"hash {id_}"}),
            "results_json": json.dumps({"severity": {"zone": zone, "trend_rpm": [600]}}),
        }
        for id_, zone in ((1, "good"), (2, "alarm"))
    ]
    engine = make_engine(data_dir / "app.db")
    with engine.begin() as con:
        for name, rows in {"project": [{"id": n} for n in (1, 2, 3)], "analysis_run": runs}.items():
            table = sa.Table(name, sa.MetaData(), autoload_with=con)
            blank = {
                c.name: datetime(2026, 1, 1) if isinstance(c.type, sa.DateTime) else 0
                for c in table.columns
                if not c.nullable
            }
            con.execute(table.insert(), [blank | row for row in rows])
    engine.dispose()
    return data_dir


def test_measurements_get_their_date_from_their_files(first_schema):
    run_migrations()
    assert _query(first_schema / "app.db", "SELECT id, measured_at FROM project") == [
        (1, "2023-11-14 22:13:20.000000"),
        (2, None),
        (3, None),
    ]


def test_projects_get_the_rating_of_their_newest_run(first_schema):
    run_migrations()
    rows = _query(first_schema / "app.db", "SELECT severity, severity_inputs_hash FROM project")
    assert rows == [('{"zone":"alarm"}', "hash 2"), (None, None), (None, None)]


def test_the_bowl_diameter_makes_way_for_limits(first_schema):
    db = first_schema / "app.db"
    stored = decanter_document(bowl_diameter_mm=520)
    _query(db, "UPDATE project SET bowl_diameter_mm = 520 WHERE id = 1")
    _query(
        db,
        "INSERT INTO machine_profile (name, data, created_at, updated_at)"
        " VALUES ('Test', ?, '2026-01-01', '2026-01-01')",
        json.dumps(stored),
    )
    run_migrations()
    assert _query(db, "SELECT vibration_limits FROM project") == [(None,)] * 3
    [(data,)] = _query(db, "SELECT data FROM machine_profile")
    assert json.loads(data) == decanter_document()


def test_an_update_keeps_a_copy_from_before(first_schema):
    run_migrations()
    run_migrations()  # nothing to do, so nothing to keep
    [kept] = first_schema.glob(".pre-update-*/app.db")
    assert _query(kept, "SELECT version_num FROM alembic_version") == [("0001",)]
    assert _query(kept, "SELECT count(*) FROM project") == [(3,)]


def test_an_update_that_fails_changes_nothing(first_schema):
    db = first_schema / "app.db"
    _query(
        db,
        "CREATE TRIGGER in_the_way BEFORE UPDATE ON project"
        " BEGIN SELECT RAISE(ABORT, 'disk is full'); END",
    )
    with pytest.raises(sa.exc.IntegrityError, match="disk is full"):
        run_migrations()
    assert "measured_at" not in {name for (_, name, *_) in _query(db, "PRAGMA table_info(project)")}
    _query(db, "DROP TRIGGER in_the_way")
    run_migrations()
    assert _query(db, "SELECT version_num FROM alembic_version") == [(HEAD,)]


def test_refuses_data_of_a_newer_version(data_dir):
    run_migrations()
    _query(data_dir / "app.db", "UPDATE alembic_version SET version_num = '9999'")
    with pytest.raises(ConfigError, match="a newer version of CentriMinds"):
        run_migrations()


def test_refuses_what_is_no_database(data_dir):
    (data_dir / "app.db").write_text("not a database " * 100)
    with pytest.raises(ConfigError, match=r"cannot read the database .*app\.db"):
        run_migrations()


def test_neither_the_working_directory_nor_the_path_matters(tmp_path, monkeypatch):
    # The desktop app starts wherever it was opened, for users whose home
    # folder can be called anything.
    data_dir = tmp_path / "Jörg & 100% (?) #1"
    monkeypatch.setenv("DATA_DIR", str(data_dir))
    monkeypatch.chdir(tmp_path)
    get_settings.cache_clear()
    try:
        run_migrations()
    finally:
        get_settings.cache_clear()
    assert (data_dir / "app.db").is_file()


def _same_float(_context, _reflected_column, _model_column, reflected, model):
    # The models' `float` columns are Double, the migration's FLOAT: SQLite
    # stores both as an 8-byte REAL, and reflects either as FLOAT.
    if isinstance(reflected, sa.Float) and isinstance(model, sa.Float):
        return False
    return None  # Alembic's own comparison


def test_migrated_schema_matches_the_models(data_dir):
    # Tables, columns, types, nullability, indexes, unique and foreign keys.
    run_migrations()
    engine = make_engine(data_dir / "app.db")
    try:
        with engine.connect() as conn:
            context = MigrationContext.configure(conn, opts={"compare_type": _same_float})
            diff = compare_metadata(context, Base.metadata)
    finally:
        engine.dispose()
    assert diff == []


def test_startup_migrations_keep_existing_loggers(data_dir):
    # Guards against the fileConfig call in alembic/env.py disabling every
    # logger that already exists, which silences uvicorn's request and error
    # logs for the lifetime of the process.
    probe = logging.getLogger("uvicorn.error")
    run_migrations()
    assert not probe.disabled
