"""The built web app served next to the API: files, page addresses, headers."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import __version__
from app.config import get_settings
from app.db import reset_engine_cache
from app.main import FORM_OVERHEAD_BYTES, create_app

PAGE = "<!doctype html><div id=root></div>"
SCRIPT = "console.log('hello');" * 100
NAVIGATION = {"Accept": "text/html,application/xhtml+xml,*/*;q=0.8"}


@pytest.fixture
def environment(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[pytest.MonkeyPatch]:
    """An instance configured through the environment, with a small web app."""
    web = tmp_path / "web"
    (web / "assets").mkdir(parents=True)
    (web / "index.html").write_text(PAGE)
    (web / "theme-init.js").write_text("// theme")
    (web / "favicon.svg").write_text("<svg xmlns='http://www.w3.org/2000/svg'/>")
    (web / "assets" / "index-abc123.js").write_text(SCRIPT)
    monkeypatch.setenv("WEB_DIR", str(web))
    monkeypatch.setenv("DATA_DIR", str(tmp_path / "data"))
    get_settings.cache_clear()
    reset_engine_cache()
    yield monkeypatch
    get_settings.cache_clear()
    reset_engine_cache()


@pytest.fixture
def web(environment) -> Iterator[TestClient]:
    with TestClient(create_app()) as client:
        yield client


@pytest.mark.parametrize("path", ["/", "/projects/3", "/machines/7"])
def test_page_addresses_open_the_app(web, path):
    resp = web.get(path, headers=NAVIGATION)
    assert resp.status_code == 200
    assert resp.text == PAGE
    assert resp.headers["cache-control"] == "no-cache"


def test_the_api_comes_first(web):
    assert web.get("/api/health").json() == {"status": "ok", "version": __version__}
    resp = web.get("/api/nothing-here")
    assert resp.status_code == 404
    assert resp.json() == {"detail": "Not Found"}


def test_a_missing_file_is_not_the_page(web):
    # A script that turns out to be HTML fails in ways that are hard to read.
    resp = web.get("/assets/index-old999.js", headers={"Accept": "*/*"})
    assert resp.status_code == 404
    assert resp.headers["cache-control"] == "no-cache"


def test_hashed_files_are_kept_for_good_and_others_for_a_day(web):
    resp = web.get("/assets/index-abc123.js")
    assert resp.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert resp.headers["content-type"].startswith("text/javascript")
    assert resp.headers["content-encoding"] == "gzip"
    assert resp.text == SCRIPT
    assert web.get("/favicon.svg").headers["cache-control"] == "public, max-age=86400"
    assert web.get("/theme-init.js").headers["cache-control"] == "no-cache"


def test_an_unchanged_page_is_not_sent_again(web):
    etag = web.get("/").headers["etag"]
    resp = web.get("/", headers={"If-None-Match": etag})
    assert resp.status_code == 304
    assert resp.headers["cache-control"] == "no-cache"


@pytest.mark.parametrize("path", ["/", "/assets/index-abc123.js", "/api/health", "/api/projects"])
def test_every_response_carries_the_security_headers(web, path):
    headers = web.get(path).headers
    assert "script-src 'self' blob:;" in headers["content-security-policy"]
    assert "frame-ancestors 'none'" in headers["content-security-policy"]
    assert headers["x-content-type-options"] == "nosniff"
    assert headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert headers["cross-origin-opener-policy"] == "same-origin"
    assert "camera=()" in headers["permissions-policy"]


def test_the_api_documentation_is_off_unless_asked_for(environment):
    with TestClient(create_app()) as client:
        # The web app's page, not the documentation, and as strict as any.
        resp = client.get("/docs", headers=NAVIGATION)
        assert resp.text == PAGE
        assert "content-security-policy" in resp.headers
        assert client.get("/openapi.json").status_code == 404

    environment.setenv("API_DOCS", "true")
    get_settings.cache_clear()
    with TestClient(create_app()) as client:
        assert "swagger" in client.get("/docs").text.lower()
        assert client.get("/openapi.json").json()["info"]["version"] == __version__


def test_a_body_that_can_only_be_too_large_is_cut_off(environment):
    environment.setenv("MAX_UPLOAD_MB", "1")
    get_settings.cache_clear()
    with TestClient(create_app()) as client:
        body = b"x" * (1024 * 1024 + FORM_OVERHEAD_BYTES + 1)
        assert client.post("/api/projects", content=body).status_code == 413


def test_without_a_built_app_only_the_api_is_served(environment, tmp_path):
    environment.setenv("WEB_DIR", str(tmp_path / "nothing"))
    get_settings.cache_clear()
    with TestClient(create_app()) as client:
        assert client.get("/api/health").status_code == 200
        assert client.get("/", headers=NAVIGATION).status_code == 404
