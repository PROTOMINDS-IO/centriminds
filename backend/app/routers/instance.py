"""What an instance says about itself, to anyone: is it up, what does it offer."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from .. import __version__
from ..auth import no_accounts, sign_up_open
from ..config import Settings, get_settings
from ..db import get_session
from ..schemas import AppConfig

router = APIRouter(prefix="/api", tags=["instance"])


@router.get("/health")
def health(session: Session = Depends(get_session)) -> dict[str, str]:
    """Liveness and database reachability (the container's health check)."""
    session.execute(text("SELECT 1"))
    return {"status": "ok", "version": __version__}


@router.get("/config")
def config(
    session: Session = Depends(get_session), settings: Settings = Depends(get_settings)
) -> AppConfig:
    return AppConfig(
        version=__version__,
        allow_registration=sign_up_open(session, settings),
        first_run=no_accounts(session),
        local=settings.local_mode,
        max_upload_mb=settings.max_upload_mb,
    )
