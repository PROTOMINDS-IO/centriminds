"""CRUD endpoints for Projects.

POST creates a project from a multipart upload (an `.odx` export or a CSV
table) and metadata form fields. The file is parsed to validate the format,
its shape is cached on the Project row, the raw bytes are written to
`settings.odx_dir/<project_id>.odx` so analysis endpoints can re-read them,
and the first analysis runs.

Every route sees only the signed-in user's projects; anyone else's are
treated as missing (404, or `deleted: 0` on DELETE).
"""

from __future__ import annotations

import contextlib
import os
from collections.abc import Sequence
from datetime import UTC
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..analysis.decanter_severity import NotRatableError
from ..analysis.pipeline import PIPELINE_VERSION, run_and_persist
from ..analysis.spectrogram import prime_cache
from ..auth import get_current_user
from ..config import Settings, get_settings
from ..db import get_session
from ..errors import AppError
from ..io.reader import read_sweep
from ..io.sweep import Sweep, SweepError
from ..models import (
    ALLOWED_DIRECTIONS,
    ALLOWED_STATUSES,
    MeasurementMetadata,
    Project,
    User,
)
from ..physics.expressions import FormulaError
from ..profiles import (
    detect_profile,
    document,
    generic_row,
    inputs_hash,
    project_profile,
    require_visible,
)
from ..schemas import DeleteResponse, ProjectRead, ProjectUpdate
from ._common import require_project

router = APIRouter(prefix="/api/projects", tags=["projects"])


def _read_all(session: Session, projects: Sequence[Project]) -> list[ProjectRead]:
    """The projects, each with what it owes to its machine profile."""
    generic = generic_row(session)
    documents = {
        p: document(p) for p in {project.machine_profile or generic for project in projects}
    }
    out = []
    for project in projects:
        profile = project.machine_profile or generic
        read = ProjectRead.model_validate(project, from_attributes=True)
        read.machine_name = profile.name
        read.analysis_inputs_hash = inputs_hash(PIPELINE_VERSION, project, documents[profile])
        read.severity_current = project.severity_inputs_hash == read.analysis_inputs_hash
        out.append(read)
    return out


def _read(session: Session, project: Project) -> ProjectRead:
    return _read_all(session, [project])[0]


def _profile_id_for(session: Session, user: User, profile_id: int | None) -> int | None:
    """A profile the account may use, as stored on a project: the generic
    built-in is stored as None."""
    if profile_id is None:
        return None
    row = require_visible(session, user, profile_id)
    return None if row.user_id is None else row.id


def _validate_sensor_direction(value: str | None) -> str | None:
    if value is None or value == "":
        return None
    if value not in ALLOWED_DIRECTIONS:
        allowed = sorted(ALLOWED_DIRECTIONS)
        raise AppError(
            400,
            "invalid_sensor_direction",
            f"sensor_direction must be one of {allowed}",
            params={"value": value, "allowed": allowed},
        )
    return value


def _validate_status(value: str | None) -> str | None:
    if value is None:
        return None
    if value not in ALLOWED_STATUSES:
        allowed = sorted(ALLOWED_STATUSES)
        raise AppError(
            400,
            "invalid_status",
            f"status must be one of {allowed}",
            params={"value": value, "allowed": allowed},
        )
    return value


def _too_large(settings: Settings) -> AppError:
    return AppError(
        413,
        "file_too_large",
        f"File is larger than {settings.max_upload_mb} MB",
        params={"max_mb": settings.max_upload_mb},
    )


def project_from_upload(
    user: User,
    parsed: Sweep,
    *,
    name: str,
    filename: str,
    profile_id: int | None,
    profile_chosen: bool,
    detected_id: int | None,
    notes_markdown: str = "",
) -> Project:
    """A new Project row for an uploaded sweep, its shape cached from the file
    (not yet added to a session: `store_upload` does that)."""
    return Project(
        user_id=user.id,
        name=name,
        machine_profile_id=profile_id,
        machine_profile_chosen=profile_chosen,
        notes_markdown=notes_markdown,
        odx_filename=filename,
        odx_hash=parsed.content_sha256,
        n_blocks=len(parsed.ref_speeds),
        bin_count=len(parsed.freq_axis),
        freq_min_hz=parsed.freq_axis[0],
        freq_max_hz=parsed.freq_axis[-1],
        freq_step_hz=(
            parsed.freq_axis[1] - parsed.freq_axis[0] if len(parsed.freq_axis) > 1 else 0.0
        ),
        rpm_min=min(parsed.ref_speeds),
        rpm_max=max(parsed.ref_speeds),
        measured_at=parsed.measured_at,
        odx_header_path=parsed.header_path,
        odx_export_human=parsed.header_export_human,
        odx_format_version=parsed.header_format_version,
        detected_profile_id=detected_id,
    )


@router.post("", response_model=ProjectRead, status_code=201)
async def create_project(
    file: UploadFile = File(..., description="VIBXPERT .odx export or CSV table"),
    name: str | None = Form(
        None,
        description="Project name. Defaults to the .odx header path or filename if omitted.",
    ),
    machine_profile_id: int | None = Form(
        None,
        description="Machine profile; left out, it is recognised from the file (else generic).",
    ),
    notes_markdown: str = Form(""),
    sensor_location: str | None = Form(None),
    sensor_direction: str | None = Form(None),
    unit: str = Form("mm/s"),
    operator: str | None = Form(None),
    site: str | None = Form(None),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
) -> ProjectRead:
    direction = _validate_sensor_direction(sensor_direction)

    limit = settings.max_upload_bytes
    if file.size is not None and file.size > limit:
        raise _too_large(settings)
    content = await file.read(limit + 1)
    if len(content) > limit:
        raise _too_large(settings)
    try:
        # CPU-bound (tens of milliseconds for a typical sweep): keep it off
        # the event loop.
        parsed = await run_in_threadpool(read_sweep, content)
    except SweepError as exc:
        raise AppError(400, exc.code, str(exc), params=exc.params) from exc

    detected = await run_in_threadpool(
        detect_profile, session, current_user, parsed.header_path, file.filename
    )
    chosen = await run_in_threadpool(_profile_id_for, session, current_user, machine_profile_id)
    if machine_profile_id is None and detected is not None:
        chosen = detected.id

    # Derive a friendly default name when the user didn't supply one.
    resolved_name = (name or "").strip()
    if not resolved_name:
        if parsed.header_path:
            resolved_name = parsed.header_path.replace("\\", " / ")
        elif file.filename:
            resolved_name = file.filename.rsplit(".", 1)[0]
        else:
            resolved_name = "Untitled project"

    project = project_from_upload(
        current_user,
        parsed,
        name=resolved_name,
        filename=file.filename or "upload.odx",
        profile_id=chosen,
        profile_chosen=machine_profile_id is not None,
        detected_id=detected.id if detected else None,
        notes_markdown=notes_markdown,
    )
    project.measurement_metadata = MeasurementMetadata(
        sensor_location=sensor_location,
        sensor_direction=direction,
        unit=unit,
        operator=operator,
        site=site,
    )
    # Disk and database work runs in a worker thread, off the event loop.
    await run_in_threadpool(store_upload, session, settings, project, content, parsed)
    await run_in_threadpool(_first_analysis, session, settings, project)
    return await run_in_threadpool(_read, session, project)


def store_upload(
    session: Session, settings: Settings, project: Project, content: bytes, parsed: Sweep
) -> None:
    """Insert the row and write its file as one unit.

    flush assigns the id and holds SQLite's write lock until commit: the file
    is in place before the row becomes visible, and an id freed by a delete
    cannot be handed out while that delete is still removing its file.
    """
    session.add(project)
    session.flush()
    settings.ensure_dirs()
    odx_path = settings.odx_dir / f"{project.id}.odx"
    try:
        _write_atomic(odx_path, content)
        session.commit()
    except Exception:
        session.rollback()
        odx_path.unlink(missing_ok=True)
        raise
    session.refresh(project)
    prime_cache(settings, project.id, parsed)


def _first_analysis(session: Session, settings: Settings, project: Project) -> None:
    """Analyse an upload at once, so that the project list can show how it is
    rated. One that cannot be is kept all the same: the workspace asks for its
    analysis again when it is opened, and shows what is in the way."""
    _, profile = project_profile(session, project)
    with contextlib.suppress(FormulaError, NotRatableError):
        run_and_persist(
            session, settings, project, profile, inputs_hash(PIPELINE_VERSION, project, profile)
        )


def _write_atomic(path: Path, content: bytes) -> None:
    """Temp file, fsync, rename: readers and backups never see half a file."""
    partial = path.with_name(f".{path.name}.part")
    try:
        with partial.open("wb") as fh:
            fh.write(content)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(partial, path)
    finally:
        partial.unlink(missing_ok=True)


@router.get("", response_model=list[ProjectRead])
def list_projects(
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
) -> list[ProjectRead]:
    projects = session.scalars(
        select(Project)
        .where(Project.user_id == current_user.id)
        .options(selectinload(Project.machine_profile), selectinload(Project.measurement_metadata))
        .order_by(Project.created_at.desc())
    ).all()
    return _read_all(session, projects)


@router.get("/{project_id}", response_model=ProjectRead)
def get_project(
    project_id: int,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
) -> ProjectRead:
    project = require_project(project_id, session, current_user)
    return _read(session, project)


@router.patch("/{project_id}", response_model=ProjectRead)
def update_project(
    project_id: int,
    update: ProjectUpdate,
    session: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
) -> ProjectRead:
    from datetime import datetime

    project = require_project(project_id, session, current_user)

    if "machine_profile_id" in update.model_fields_set:
        project.machine_profile_id = _profile_id_for(
            session, current_user, update.machine_profile_id
        )
        project.machine_profile_chosen = True
    if update.machine_parameters is not None:
        project.machine_parameters = dict(update.machine_parameters)
    if update.status is not None:
        project.status = _validate_status(update.status) or project.status
    if update.name is not None:
        project.name = update.name
    if update.notes_markdown is not None:
        project.notes_markdown = update.notes_markdown
    if "vibration_limits" in update.model_fields_set:
        limits = update.vibration_limits
        project.vibration_limits = limits.model_dump() if limits else None
    if "measured_at" in update.model_fields_set:
        project.measured_at = update.measured_at

    if update.measurement_metadata is not None:
        meta = project.measurement_metadata or MeasurementMetadata(project_id=project.id)
        for field_name, value in update.measurement_metadata.model_dump(exclude_unset=True).items():
            if field_name == "sensor_direction":
                value = _validate_sensor_direction(value)
            setattr(meta, field_name, value)
        project.measurement_metadata = meta

    project.updated_at = datetime.now(UTC)
    session.add(project)
    session.commit()
    session.refresh(project)
    return _read(session, project)


@router.delete("/{project_id}", response_model=DeleteResponse)
def delete_project(
    project_id: int,
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
) -> DeleteResponse:
    project = session.get(Project, project_id)
    if project is None or project.user_id != current_user.id:
        return DeleteResponse(deleted=0)
    session.delete(project)
    session.flush()  # write lock held: the id cannot be reissued before the file is gone
    (settings.odx_dir / f"{project_id}.odx").unlink(missing_ok=True)
    session.commit()
    return DeleteResponse(deleted=1)
