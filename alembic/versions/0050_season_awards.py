from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0050"
down_revision = "0049"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "season_awards",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("season_id", sa.Integer(), sa.ForeignKey("seasons.id"), nullable=False),
        sa.Column("season_name", sa.String(), nullable=False),
        sa.Column("leaderboard_type", sa.String(), nullable=False),
        sa.Column("rank", sa.Integer(), nullable=False),
        sa.Column("tier", sa.String(), nullable=False),
        sa.Column("points_snapshot", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "season_id", "leaderboard_type", name="uq_season_award"),
    )
    op.create_index("ix_season_awards_user_id", "season_awards", ["user_id"])
    op.create_index("ix_season_awards_season_id", "season_awards", ["season_id"])


def downgrade() -> None:
    op.drop_index("ix_season_awards_season_id", table_name="season_awards")
    op.drop_index("ix_season_awards_user_id", table_name="season_awards")
    op.drop_table("season_awards")
