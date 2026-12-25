"""What an instance says about itself without a sign-in."""

from __future__ import annotations

from app import __version__
from tests.conftest import override_settings


def test_config_is_public(unauthed_client):
    override_settings(max_upload_mb=25)
    resp = unauthed_client.get("/api/config")
    assert resp.status_code == 200
    assert resp.json() == {
        "version": __version__,
        "allow_registration": True,
        "first_run": True,
        "local": False,
        "max_upload_mb": 25,
    }


def test_health_is_public_and_asks_the_database(unauthed_client):
    resp = unauthed_client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "version": __version__}
