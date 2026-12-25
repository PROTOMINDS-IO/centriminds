"""Settings read from the environment, and the secret an instance makes itself."""

from __future__ import annotations

import os
import stat

import pytest
from pydantic import ValidationError

from app.config import Settings

SECRET = "test-secret-0123456789abcdef0123456789abcdef"  # as in conftest (.gitleaks.toml)


def test_registration_emails_are_split_trimmed_and_lower_cased(monkeypatch):
    monkeypatch.setenv("REGISTRATION_EMAILS", " Alice@Example.com, ,bob@example.com ")
    assert Settings().registration_emails == ["alice@example.com", "bob@example.com"]


def test_a_short_secret_is_refused():
    with pytest.raises(ValidationError, match="jwt_secret"):
        Settings(jwt_secret="too-short-to-sign-with")


def test_empty_variables_count_as_unset(monkeypatch):
    # What Compose passes for `${JWT_SECRET:-}`.
    monkeypatch.setenv("JWT_SECRET", "")
    monkeypatch.setenv("ALLOW_REGISTRATION", "")
    settings = Settings()
    assert settings.jwt_secret is None
    assert settings.allow_registration is None


def test_a_secret_that_is_set_is_used_and_none_is_written(tmp_path):
    assert Settings(data_dir=tmp_path, jwt_secret=SECRET).signing_key == SECRET
    assert list(tmp_path.iterdir()) == []


def test_an_instance_makes_its_own_secret_and_keeps_it(tmp_path):
    first = Settings(data_dir=tmp_path / "a").signing_key
    assert len(first) == 64
    assert Settings(data_dir=tmp_path / "a").signing_key == first
    assert Settings(data_dir=tmp_path / "b").signing_key != first
    # Complete, and nothing left over from writing it.
    assert [p.name for p in (tmp_path / "a").iterdir()] == ["jwt-secret"]


@pytest.mark.skipif(os.name == "nt", reason="Windows has no POSIX file modes")
def test_only_the_owner_reads_the_secret(tmp_path):
    _ = Settings(data_dir=tmp_path).signing_key
    assert stat.S_IMODE((tmp_path / "jwt-secret").stat().st_mode) == 0o600


def test_a_damaged_secret_is_replaced(tmp_path):
    (tmp_path / "jwt-secret").write_text("\n")
    assert len(Settings(data_dir=tmp_path).signing_key) == 64
