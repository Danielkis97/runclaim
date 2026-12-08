from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Per-user retention in days; NULL means "keep forever (until account
    # deletion)". The prune tool deletes GPS points older than this value;
    # the activity row stays so summary stats survive the trim.
    op.add_column("users", sa.Column("gps_retention_days", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "gps_retention_days")
