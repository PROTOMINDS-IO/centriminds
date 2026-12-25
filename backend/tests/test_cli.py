"""The command line around the commands: what serves, and errors in one line."""

from __future__ import annotations

import logging
from pathlib import Path

import pytest
import uvicorn

from app import __version__
from app.cli import main
from app.config import get_settings


@pytest.fixture(autouse=True)
def data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path / "data"))
    get_settings.cache_clear()
    yield tmp_path / "data"
    get_settings.cache_clear()


@pytest.fixture
def served(monkeypatch) -> list[dict]:
    """What uvicorn was asked to run, instead of running it."""
    calls: list[dict] = []
    monkeypatch.setattr(uvicorn, "run", lambda app, **options: calls.append({"app": app} | options))
    return calls


def test_serve_listens_where_it_is_told_and_only_there(served):
    assert main(["serve"]) == 0
    assert main(["serve", "--host", "192.0.2.1", "--port", "8080"]) == 0
    assert [(c["host"], c["port"]) for c in served] == [("127.0.0.1", 3000), ("192.0.2.1", 8080)]


def test_health_checks_stay_out_of_the_request_log(served, caplog):
    main(["serve"])
    access = logging.getLogger("uvicorn.access")
    with caplog.at_level(logging.INFO, logger="uvicorn.access"):
        access.info('%s - "%s"', "127.0.0.1:5000", "GET /api/health HTTP/1.1")
        access.info('%s - "%s"', "127.0.0.1:5000", "GET /api/projects HTTP/1.1")
    assert [r.getMessage() for r in caplog.records] == [
        '127.0.0.1:5000 - "GET /api/projects HTTP/1.1"'
    ]


def test_a_wrong_setting_is_named_without_its_value(served, monkeypatch, capsys):
    monkeypatch.setenv("JWT_SECRET", "hunter2")
    monkeypatch.setenv("MAX_UPLOAD_MB", "lots")
    assert main(["serve"]) == 1
    err = capsys.readouterr().err
    assert err.startswith("error: JWT_SECRET: String should have at least 32 characters; ")
    assert "MAX_UPLOAD_MB" in err
    assert "hunter2" not in err
    assert not served


def test_a_data_directory_that_cannot_be_used_is_named(served, data_dir: Path, capsys):
    data_dir.write_text("a file where the folder should be")
    assert main(["serve"]) == 1
    assert capsys.readouterr().err.startswith(f"error: cannot use the data directory {data_dir}")
    assert not served


def test_version(capsys):
    with pytest.raises(SystemExit, match="0"):
        main(["--version"])
    assert capsys.readouterr().out.strip() == __version__


def test_a_damaged_backup_is_reported_in_one_line(tmp_path, capsys):
    archive = tmp_path / "x.tar.gz"
    archive.write_bytes(b"not an archive")
    for command in (["verify", str(archive)], ["restore", str(archive), "--force"]):
        assert main(["backup", *command]) == 1
        assert capsys.readouterr().err.startswith("error: unreadable archive: ")
