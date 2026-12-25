"""What the project routers share: finding the signed-in user's project, and
the errors of reading a project's stored measurement file."""

from __future__ import annotations

from sqlalchemy.orm import Session

from ..analysis.spectrogram import SpectrogramNotFoundError
from ..errors import AppError
from ..io.sweep import SweepError
from ..models import Project, User

#: What loading a project's stored file can raise; see `stored_odx_error`.
STORED_ODX_ERRORS = (SpectrogramNotFoundError, SweepError)


def require_project(project_id: int, session: Session, current_user: User) -> Project:
    """The user's project, or a 404."""
    project = session.get(Project, project_id)
    if project is None or project.user_id != current_user.id:
        # 404, not 403: the reply must not reveal that another user's
        # project exists.
        raise AppError(404, "project_not_found", "Project not found")
    return project


def stored_odx_error(exc: SpectrogramNotFoundError | SweepError) -> AppError:
    """The API error for a stored file that is missing or cannot be read."""
    if isinstance(exc, SpectrogramNotFoundError):
        return AppError(
            404, "odx_missing", "Project record exists but its measurement file is missing"
        )
    return AppError(
        500,
        "odx_corrupt",
        f"Stored measurement file is corrupt: {exc}",
        params={"reason": exc.params.get("reason", str(exc))},
    )
