"""The app on its user's own computer: started, found again, and stopped as a
double click does it, in a process of its own; and the parts one by one."""

from __future__ import annotations

import json
import os
import re
import signal
import socket
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace
from urllib.request import ProxyHandler, Request, build_opener

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app import config, desktop, users
from app.config import BACKEND_DIR, Settings
from app.db import get_session
from app.main import app
from app.models import Base, User

ADDRESS = re.compile(r"http://127\.0\.0\.1:\d+")


def _start(data_dir: Path) -> subprocess.Popen[str]:
    return subprocess.Popen(
        [sys.executable, "-m", "app", "open", "--no-browser", "--port", "0"],
        cwd=BACKEND_DIR,
        env=os.environ | {"DATA_DIR": str(data_dir)},
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )


def _read_until(process: subprocess.Popen[str], text: str) -> str:
    assert process.stdout is not None
    seen = ""
    for line in process.stdout:
        seen += line
        if text in line:
            return seen
    raise AssertionError(f"ended without {text!r}:\n{seen}")


def _call(url: str, body: dict | None = None, token: str = "") -> dict:
    request = Request(  # noqa: S310
        url,
        data=json.dumps(body).encode() if body else None,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
    )
    with build_opener(ProxyHandler({})).open(request, timeout=10) as resp:
        return json.load(resp)


def test_it_opens_without_a_password_and_only_once_per_computer(tmp_path):
    first = _start(tmp_path / "data")
    try:
        output = _read_until(first, "#ticket=")
        address, ticket = output.splitlines()[-1].split("/#ticket=")
        assert ADDRESS.fullmatch(address)
        assert str(tmp_path / "data") in output

        assert _call(f"{address}/api/config")["local"] is True
        session = _call(f"{address}/api/auth/ticket", {"ticket": ticket})
        assert session["user"]["email"] == "me@localhost"

        # Opened again: another way into the same instance.
        again = _start(tmp_path / "data")
        output = again.communicate(timeout=30)[0]
        assert again.returncode == 0, output
        assert f"already running at {address}\n" in output
        ticket = output.splitlines()[-2].split("/#ticket=")[1]
        second = _call(f"{address}/api/auth/ticket", {"ticket": ticket})
        assert second["user"]["id"] == session["user"]["id"]
    finally:
        first.send_signal(signal.SIGINT)
        rest = first.communicate(timeout=30)[0]
    assert first.returncode == 0, rest
    assert "Traceback" not in rest
    assert not (tmp_path / "data" / desktop.ADDRESS_FILE).exists()


def test_a_folder_it_cannot_use_is_named_in_one_line(tmp_path):
    (tmp_path / "data").write_text("a file")
    process = _start(tmp_path / "data")
    output = process.communicate(timeout=30)[0]
    assert process.returncode == 1
    assert output.startswith("error: cannot use the data directory ")
    assert len(output.splitlines()) == 1


@pytest.fixture
def session(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'x.db'}")
    Base.metadata.create_all(engine)
    with Session(engine, expire_on_commit=False) as session:
        yield session
    engine.dispose()


def test_its_account_is_made_once_with_the_computers_user_name(session, monkeypatch):
    monkeypatch.setattr(desktop.getpass, "getuser", lambda: "abi")
    user = desktop.local_account(session)
    assert (user.email, user.name) == ("me@localhost", "abi")
    assert desktop.local_account(session).id == user.id


def test_a_restored_server_backup_opens_its_first_account(session):
    for name, active in [("gone", False), ("ann", True), ("bob", True)]:
        session.add(
            User(email=f"{name}@example.com", name=name, password_hash="-", is_active=active)
        )
    session.commit()
    assert desktop.local_account(session).name == "ann"


def test_its_data_can_move_to_a_server(unauthed_client):
    session = next(app.dependency_overrides[get_session]())
    desktop.local_account(session)
    password = users.new_password(session, "me@localhost")
    resp = unauthed_client.post(
        "/api/auth/login", json={"email": "me@localhost", "password": password}
    )
    assert resp.status_code == 200, resp.text


def test_a_taken_port_is_left_alone():
    with socket.create_server(("127.0.0.1", 0)) as other:
        taken = other.getsockname()[1]
        with desktop._listen(taken) as sock:
            host, port = sock.getsockname()
    assert host == "127.0.0.1"
    assert port != taken
    with desktop._listen(taken) as sock:  # free again
        assert sock.getsockname()[1] == taken


def test_a_second_start_waits_for_the_first(tmp_path, monkeypatch):
    monkeypatch.setattr(desktop, "START_SECONDS", 0.5)
    address_file = tmp_path / "address"
    address_file.write_text("http://127.0.0.1:30")  # not written to its end yet
    with pytest.raises(config.ConfigError, match="does not answer"):
        desktop._address_of_the_other(address_file)
    address_file.write_text("http://127.0.0.1:3000\n")
    assert desktop._address_of_the_other(address_file) == "http://127.0.0.1:3000"


@pytest.mark.parametrize(
    ("platform", "variables", "expected"),
    [
        ("win32", {"LOCALAPPDATA": "/u/local"}, "/u/local/CentriMinds"),
        ("darwin", {}, "/u/Library/Application Support/CentriMinds"),
        ("linux", {}, "/u/.local/share/centriminds"),
        ("linux", {"XDG_DATA_HOME": "/x"}, "/x/centriminds"),
    ],
)
def test_the_download_keeps_its_data_with_the_users(monkeypatch, platform, variables, expected):
    monkeypatch.setattr(config, "sys", SimpleNamespace(frozen=True, platform=platform))
    monkeypatch.delenv("DATA_DIR")
    monkeypatch.delenv("XDG_DATA_HOME", raising=False)
    monkeypatch.setenv("HOME", "/u")
    for name, value in variables.items():
        monkeypatch.setenv(name, value)
    assert Settings().data_dir == Path(expected)


class TestBrowser:
    @pytest.fixture(autouse=True)
    def opened(self, monkeypatch) -> list[str]:
        calls: list[str] = []
        monkeypatch.setattr(desktop.webbrowser, "open", lambda url: not calls.append(url))
        monkeypatch.setattr(desktop.sys, "platform", "linux")
        monkeypatch.setenv("DISPLAY", ":0")
        return calls

    def test_it_is_opened(self, opened, capsys):
        desktop._open_browser("http://127.0.0.1:3000/#ticket=x")
        assert opened == ["http://127.0.0.1:3000/#ticket=x"]
        assert capsys.readouterr().out == ""

    def test_without_a_desktop_the_address_is_printed(self, opened, monkeypatch, capsys):
        monkeypatch.delenv("DISPLAY")
        monkeypatch.delenv("WAYLAND_DISPLAY", raising=False)
        desktop._open_browser("http://127.0.0.1:3000/#ticket=x")
        assert opened == []
        assert "http://127.0.0.1:3000/#ticket=x\n" in capsys.readouterr().out

    def test_the_address_is_printed_when_no_browser_opens(self, monkeypatch, capsys):
        monkeypatch.setattr(desktop.webbrowser, "open", lambda url: False)
        desktop._open_browser("http://127.0.0.1:3000/#ticket=x")
        assert "http://127.0.0.1:3000/#ticket=x\n" in capsys.readouterr().out

    def test_it_gets_its_own_libraries_back(self, monkeypatch):
        monkeypatch.setattr(desktop.sys, "frozen", True, raising=False)
        monkeypatch.setenv("LD_LIBRARY_PATH", "/bundle/_internal")
        monkeypatch.setenv("LD_LIBRARY_PATH_ORIG", "/opt/lib")
        desktop._open_browser("http://127.0.0.1:3000")
        assert os.environ["LD_LIBRARY_PATH"] == "/opt/lib"
        monkeypatch.setenv("LD_LIBRARY_PATH", "/bundle/_internal")
        monkeypatch.delenv("LD_LIBRARY_PATH_ORIG", raising=False)
        desktop._open_browser("http://127.0.0.1:3000")
        assert "LD_LIBRARY_PATH" not in os.environ
