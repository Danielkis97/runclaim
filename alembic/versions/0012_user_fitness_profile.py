from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Fitness-profile fields used for calorie estimation, VO2 derivation, and
    # age-appropriate heart-rate zones. All optional — the app degrades to
    # rough estimates when missing.
    op.add_column("users", sa.Column("weight_kg", sa.Float(), nullable=True))
    op.add_column("users", sa.Column("height_cm", sa.Integer(), nullable=True))
    op.add_column("users", sa.Column("birth_year", sa.Integer(), nullable=True))
    # Weekly goals (NULL = no goal set; UI shows "Set a goal" CTA).
    op.add_column("users", sa.Column("weekly_distance_goal_m", sa.Float(), nullable=True))
    op.add_column("users", sa.Column("weekly_run_count_goal", sa.Integer(), nullable=True))


def downgrade() -> None:
    for col in ("weekly_run_count_goal", "weekly_distance_goal_m", "birth_year", "height_cm", "weight_kg"):
        op.drop_column("users", col)
