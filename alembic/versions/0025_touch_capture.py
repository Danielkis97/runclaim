from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0025"
down_revision = "0024"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Mark each capture event so leaderboards / stats can distinguish loop
    # captures from touch captures. Loop = closed-route, touch = walked
    # through the cell. Default "loop" preserves existing rows.
    op.add_column(
        "capture_events",
        sa.Column("capture_mode", sa.String(length=16), nullable=False, server_default="loop"),
    )


def downgrade() -> None:
    op.drop_column("capture_events", "capture_mode")
