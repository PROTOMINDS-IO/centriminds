"""Application settings, read from the environment and validated at startup.

Every setting maps to an upper-case environment variable of the same name
(`DATA_DIR`, `JWT_SECRET`, …). None of them has to be set: the defaults are
the safe choice, so an instance started without any configuration signs its
sessions with a secret of its own and lets only its first visitor create an
account.

Tests override `get_settings` through FastAPI's dependency overrides.
"""

from __future__ import annotations

import os
import secrets
import sys
from functools import cached_property, lru_cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import Field, ValidationError, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

#: Holds app/, alembic/ and, where the web app is built in, web/.
BACKEND_DIR = Path(__file__).resolve().parent.parent

#: Shortest secret that may sign sessions (RFC 7518 asks for the hash's size).
SECRET_MIN_LEN = 32


class ConfigError(RuntimeError):
    """The settings or the data directory do not allow a start; the message
    says why in one line (cli.py prints it instead of a traceback)."""


def _default_data_dir() -> Path:
    """`data` where the app is started. The downloaded program is started from
    anywhere, so there it is the user's folder for the data of programs."""
    if not getattr(sys, "frozen", False):
        return Path("data")
    if sys.platform == "win32":
        return Path(os.environ["LOCALAPPDATA"]) / "CentriMinds"
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "CentriMinds"
    base = os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share"
    return Path(base) / "centriminds"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")

    data_dir: Path = Field(default_factory=_default_data_dir)
    #: The built web app (frontend/dist). Missing, as in a source checkout,
    #: only the API is served and Vite's dev server has the rest.
    web_dir: Path = BACKEND_DIR / "web"
    #: Signs the sessions. Unset, a random one is made once and kept in the
    #: data directory (`signing_key`).
    jwt_secret: str | None = Field(default=None, min_length=SECRET_MIN_LEN)
    jwt_algorithm: Literal["HS256", "HS384", "HS512"] = "HS256"
    jwt_expire_days: int = Field(default=7, ge=1, le=90)
    #: true: sign-up is open. false: closed. Unset: open until the first
    #: account exists, and to the addresses in REGISTRATION_EMAILS.
    allow_registration: bool | None = None
    #: The only addresses that may sign up, comma-separated in the
    #: environment; empty names none in particular.
    registration_emails: Annotated[list[str], NoDecode] = []
    max_upload_mb: int = Field(default=100, ge=1, le=1024)
    #: Sign-in, sign-up and password-change attempts per client IP per minute.
    auth_attempts_per_minute: int = Field(default=10, ge=1, le=1000)
    #: Interactive API documentation at /docs, for development.
    api_docs: bool = False
    #: Set by desktop.py: the web app is opened by a program on its user's own
    #: computer, and shows nothing about signing in and out.
    local_mode: bool = False

    @field_validator("jwt_secret", "allow_registration", mode="before")
    @classmethod
    def _empty_is_unset(cls, value: object) -> object:
        # Compose passes `JWT_SECRET: ${JWT_SECRET:-}` as an empty string.
        return None if value == "" else value

    @field_validator("registration_emails", mode="before")
    @classmethod
    def _split_emails(cls, value: object) -> object:
        # Compared with the lower-cased address the sign-up stores.
        if isinstance(value, str):
            value = value.split(",")
        if isinstance(value, list):
            return [e.strip().lower() for e in value if isinstance(e, str) and e.strip()]
        return value

    @field_validator("data_dir", "web_dir")
    @classmethod
    def _absolute(cls, value: Path) -> Path:
        return value.resolve()

    @property
    def db_path(self) -> Path:
        return self.data_dir / "app.db"

    @property
    def odx_dir(self) -> Path:
        """The uploads as they came, `<project id>.odx` each, CSV tables too."""
        return self.data_dir / "odx"

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @cached_property
    def signing_key(self) -> str:
        """JWT_SECRET, or this instance's own secret from the data directory."""
        return self.jwt_secret or _own_secret(self.data_dir / "jwt-secret")

    def ensure_dirs(self) -> None:
        """Create the data directory, and make sure it can be written to."""
        try:
            # For its owner only; one that is there already stays as it is.
            self.data_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
            self.odx_dir.mkdir(exist_ok=True)
            if not os.access(self.data_dir, os.W_OK):
                raise PermissionError("it is not writable")
        except OSError as exc:
            # The usual cause: a folder of someone else's mounted as /data.
            user = f" as user {os.getuid()}" if hasattr(os, "getuid") else ""
            raise ConfigError(
                f"cannot use the data directory {self.data_dir}{user}: {exc}"
            ) from exc


def _own_secret(path: Path) -> str:
    """The secret kept in `path`, made on first use.

    Only its owner can read the file. Backups leave it out: an instance
    restored elsewhere makes a new one, and its users sign in again.
    """
    if path.is_file():
        secret = path.read_text("ascii").strip()
        if len(secret) >= SECRET_MIN_LEN:
            return secret
    secret = secrets.token_hex(32)
    path.parent.mkdir(parents=True, exist_ok=True)
    # Complete before it gets its name, so a crash never leaves half a secret.
    partial = path.with_suffix(".part")
    partial.unlink(missing_ok=True)
    fd = os.open(partial, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="ascii") as fh:
        fh.write(secret + "\n")
    partial.replace(path)
    return secret


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Cached settings; `get_settings.cache_clear()` picks up env changes."""
    try:
        return Settings()
    except ValidationError as exc:
        # Pydantic's own message repeats the values, and one is a secret.
        problems = (f"{str(e['loc'][0]).upper()}: {e['msg']}" for e in exc.errors())
        raise ConfigError("; ".join(problems)) from None
