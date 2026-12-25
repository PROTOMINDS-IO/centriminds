"""What following a machine over time needs of its measurements: when each was
taken, and how it was rated.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-24

An .odx export dates its spectra, so the measurements that are there get their
date from their files. CSV tables have none. The ratings come from the newest
analyses.
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path

import sqlalchemy as sa
from alembic import op

from app.config import get_settings

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

#: The first spectrum's date, in seconds since 1970 (0 where the instrument did
#: not know it).
_FIRST_DATE = re.compile(rb"^#Date[ \t]*\r?\n[ \t]*([1-9]\d{0,10})[ \t]*=", re.MULTILINE)
#: It follows the header, which takes a few hundred bytes.
_HEAD_BYTES = 1 << 16


def _measured_at(path: Path) -> datetime | None:
    try:
        with path.open("rb") as fh:
            date = _FIRST_DATE.search(fh.read(_HEAD_BYTES))
    except OSError:  # a project whose file is gone stays without a date
        return None
    return datetime.fromtimestamp(int(date[1]), UTC) if date else None


_COPY_RATINGS = """
UPDATE project
SET severity = json_remove(
        json_extract(run.results_json, '$.severity'), '$.trend_rpm', '$.trend_mm_s'
    ),
    severity_inputs_hash = json_extract(run.params_json, '$.inputs_hash')
FROM analysis_run AS run
WHERE run.id = (
    SELECT max(id) FROM analysis_run WHERE project_id = project.id AND type = 'physics'
)
"""


def upgrade() -> None:
    op.add_column("project", sa.Column("measured_at", sa.DateTime(), nullable=True))
    op.add_column("project", sa.Column("severity", sa.JSON(), nullable=True))
    op.add_column("project", sa.Column("severity_inputs_hash", sa.String(), nullable=True))
    op.execute(_COPY_RATINGS)
    project = sa.table(
        "project", sa.column("id", sa.Integer), sa.column("measured_at", sa.DateTime)
    )
    connection = op.get_bind()
    odx_dir = get_settings().odx_dir
    for id_ in connection.scalars(sa.select(project.c.id)).all():
        if measured_at := _measured_at(odx_dir / f"{id_}.odx"):
            connection.execute(
                project.update().where(project.c.id == id_).values(measured_at=measured_at)
            )


def downgrade() -> None:
    for column in ("severity_inputs_hash", "severity", "measured_at"):
        op.drop_column("project", column)
