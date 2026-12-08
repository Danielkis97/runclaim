from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0021"
down_revision = "0020"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Set the first time progress crossed target. Used as a single-shot guard
    # for the push notification so we don't spam members on every read.
    op.add_column("team_challenges", sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("team_challenges", "completed_at")
