"""The desktop app's sign-in: a ticket opens an account once, and briefly."""

from __future__ import annotations

import pytest

from app import tickets
from app.config import Settings, get_settings
from app.db import get_session
from app.main import app
from app.models import User
from app.tickets import create_ticket, redeem_ticket
from tests.conftest import override_settings


@pytest.fixture
def settings(client) -> Settings:
    """The settings of `client`'s server."""
    return app.dependency_overrides[get_settings]()


@pytest.fixture
def ticket(client, settings) -> str:
    """A ticket for tester@example.com."""
    session = next(app.dependency_overrides[get_session]())
    return create_ticket(session.get(User, 1), settings)


def test_a_ticket_opens_its_account(client, ticket):
    resp = client.post("/api/auth/ticket", json={"ticket": ticket})
    assert resp.status_code == 200, resp.text
    assert resp.json()["user"]["email"] == "tester@example.com"
    client.headers["Authorization"] = f"Bearer {resp.json()['access_token']}"
    assert client.get("/api/auth/me").status_code == 200


def test_a_ticket_works_once(client, ticket):
    assert client.post("/api/auth/ticket", json={"ticket": ticket}).status_code == 200
    resp = client.post("/api/auth/ticket", json={"ticket": ticket})
    assert resp.status_code == 403
    assert resp.json()["code"] == "invalid_ticket"
    assert client.get("/api/auth/me").status_code == 200  # the session goes on


def test_a_ticket_does_not_last(client, ticket, monkeypatch):
    monkeypatch.setattr(tickets, "LIFETIME_SECONDS", -1)
    session = next(app.dependency_overrides[get_session]())
    late = create_ticket(session.get(User, 1), app.dependency_overrides[get_settings]())
    assert client.post("/api/auth/ticket", json={"ticket": late}).status_code == 403


def test_what_was_used_is_forgotten_once_it_has_expired(ticket, settings, monkeypatch):
    monkeypatch.setattr(tickets, "_used", {"long ago": 1.0})
    assert redeem_ticket(ticket, settings) == 1
    assert "long ago" not in tickets._used
    assert len(tickets._used) == 1


def test_only_the_instances_own_key_makes_tickets(client, ticket):
    override_settings(jwt_secret="another-secret-0123456789abcdef0123456789")
    assert client.post("/api/auth/ticket", json={"ticket": ticket}).status_code == 403


def test_tickets_and_session_tokens_do_not_pass_for_each_other(client, ticket):
    token = client.headers["Authorization"].removeprefix("Bearer ")
    assert client.post("/api/auth/ticket", json={"ticket": token}).status_code == 403
    client.headers["Authorization"] = f"Bearer {ticket}"
    assert client.get("/api/auth/me").status_code == 401


def test_a_disabled_account_stays_closed(client, ticket):
    session = next(app.dependency_overrides[get_session]())
    session.get(User, 1).is_active = False
    session.commit()
    assert client.post("/api/auth/ticket", json={"ticket": ticket}).status_code == 403
