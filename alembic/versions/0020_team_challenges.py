from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0020"
down_revision = "0019"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "team_challenges",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("team_color", sa.String(length=16), nullable=False),
        # "captures" -> count of CaptureEvents in the window
        # "distance_m" -> sum of Activity.distance_m in the window
        sa.Column("metric", sa.String(length=32), nullable=False),
        sa.Column("target", sa.Integer(), nullable=False),
        sa.Column("period_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("period_end", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("team_color", "metric", "period_start", name="uq_team_challenge_window"),
    )


def downgrade() -> None:
    op.drop_table("team_challenges")
