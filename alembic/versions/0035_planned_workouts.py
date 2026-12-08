from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0035"
down_revision = "0034"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "planned_workouts",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("scheduled_date", sa.Date(), nullable=False),
        sa.Column("workout_type", sa.String(32), nullable=False),  # easy / tempo / intervals / long / rest
        sa.Column("target_distance_m", sa.Float(), nullable=True),
        sa.Column("target_pace_sec_km", sa.Integer(), nullable=True),
        sa.Column("note", sa.String(500), nullable=True),
        sa.Column("reminder_sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_activity_id", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_planned_workouts_user_date",
        "planned_workouts",
        ["user_id", "scheduled_date"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("ix_planned_workouts_user_date", table_name="planned_workouts")
    op.drop_table("planned_workouts")
