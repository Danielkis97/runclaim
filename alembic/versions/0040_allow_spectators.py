from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0040"
down_revision = "0039"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Master switch for live-position visibility. Default OFF (opt-in) — the
    # most sensitive data surface (real-time GPS) is private until the user
    # explicitly enables spectating.
    op.add_column(
        "users",
        sa.Column("allow_spectators", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("users", "allow_spectators")
