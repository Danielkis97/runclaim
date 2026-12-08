from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0051"
down_revision = "0050"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "region_awards",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("period_label", sa.String(), nullable=False),
        sa.Column("period_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("region_code", sa.String(), nullable=False),
        sa.Column("region_name", sa.String(), nullable=False),
        sa.Column("rank", sa.Integer(), nullable=False),
        sa.Column("tier", sa.String(), nullable=False),
        sa.Column("score_snapshot", sa.Float(), nullable=False),
        sa.Column("members_count", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "period_label", name="uq_region_award"),
    )
    op.create_index("ix_region_awards_user_id", "region_awards", ["user_id"])
    op.create_index("ix_region_awards_period_label", "region_awards", ["period_label"])


def downgrade() -> None:
    op.drop_index("ix_region_awards_period_label", table_name="region_awards")
    op.drop_index("ix_region_awards_user_id", table_name="region_awards")
    op.drop_table("region_awards")
