"""The account commands (`python -m app users …`)."""

from __future__ import annotations

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.cli import main
from app.config import get_settings
from app.db import reset_engine_cache
from app.main import create_app


@pytest.fixture
def instance(tmp_path, monkeypatch) -> Iterator[TestClient]:
    """An instance on its own data directory, as the commands find it."""
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    get_settings.cache_clear()
    reset_engine_cache()
    with TestClient(create_app()) as client:
        yield client
    get_settings.cache_clear()
    reset_engine_cache()


def _login(client: TestClient, email: str, password: str):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_add_prints_a_password_that_signs_in(instance, capsys):
    assert main(["users", "add", "Bob@Example.com", "--name", "Bob"]) == 0
    password = capsys.readouterr().out.strip()
    resp = _login(instance, "bob@example.com", password)
    assert resp.status_code == 200
    assert resp.json()["user"]["name"] == "Bob"

    assert main(["users", "list"]) == 0
    assert capsys.readouterr().out == "bob@example.com  Bob\n"


def test_a_new_password_replaces_the_old_and_ends_the_sessions(instance, capsys):
    main(["users", "add", "bob@example.com"])
    old = capsys.readouterr().out.strip()
    token = _login(instance, "bob@example.com", old).json()["access_token"]

    assert main(["users", "password", "bob@example.com"]) == 0
    new = capsys.readouterr().out.strip()
    assert _login(instance, "bob@example.com", old).status_code == 401
    assert _login(instance, "bob@example.com", new).status_code == 200
    me = instance.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 401


def test_a_disabled_account_is_refused_until_it_is_enabled(instance, capsys):
    main(["users", "add", "bob@example.com"])
    password = capsys.readouterr().out.strip()
    assert main(["users", "disable", "bob@example.com"]) == 0
    assert _login(instance, "bob@example.com", password).status_code == 403
    main(["users", "list"])
    assert "(disabled)" in capsys.readouterr().out
    assert main(["users", "enable", "bob@example.com"]) == 0
    assert _login(instance, "bob@example.com", password).status_code == 200


@pytest.mark.parametrize(
    ("command", "message"),
    [
        (["users", "password", "nobody@example.com"], "no account for nobody@example.com"),
        (["users", "add", "not an address"], "not an email address"),
    ],
)
def test_mistakes_are_explained(instance, capsys, command, message):
    assert main(command) == 1
    assert message in capsys.readouterr().err


def test_an_address_gets_one_account(instance, capsys):
    main(["users", "add", "bob@example.com"])
    assert main(["users", "add", "BOB@example.com"]) == 1
    assert "already has an account" in capsys.readouterr().err
