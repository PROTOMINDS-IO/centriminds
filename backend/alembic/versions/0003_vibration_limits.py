"""The vibration limits of a machine, in place of its bowl diameter.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-25

The rating chose its limits by the diameter, and nothing else used it. The
limits are now entered: in a machine profile, or for one measurement.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("project", sa.Column("vibration_limits", sa.JSON(), nullable=True))
    op.drop_column("project", "bowl_diameter_mm")
    op.execute("UPDATE machine_profile SET data = json_remove(data, '$.bowl_diameter_mm')")


def downgrade() -> None:
    op.execute("UPDATE machine_profile SET data = json_remove(data, '$.vibration_limits')")
    op.add_column("project", sa.Column("bowl_diameter_mm", sa.Float(), nullable=True))
    op.drop_column("project", "vibration_limits")
