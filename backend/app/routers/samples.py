"""POST /api/samples: put the sample data (samples.py) into the account."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..config import Settings, get_settings
from ..db import get_session
from ..models import User
from ..samples import add_samples
from ..schemas import SamplesAdded, SamplesRequest

router = APIRouter(prefix="/api/samples", tags=["samples"])


@router.post("", status_code=201)
def create_samples(
    body: SamplesRequest,
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
) -> SamplesAdded:
    return SamplesAdded(added=add_samples(session, settings, current_user, body.language))
