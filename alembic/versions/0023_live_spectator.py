from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0023"
down_revision = "0022"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Long-lived permission grant: once accepted, the spectator can poll the
    # runner's live position any time the runner has an active session.
    op.create_table(
        "spectator_requests",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("requester_id", sa.String(), nullable=False),
        sa.Column("runner_id", sa.String(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),  # pending / accepted / declined
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["requester_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["runner_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("requester_id", "runner_id", name="uq_spectator_pair"),
    )
    # Single row per runner — overwritten on every position publish. TTL is
    # enforced on read by comparing published_at against now() vs a 60s window.
    op.create_table(
        "live_positions",
        sa.Column("user_id", sa.String(), primary_key=True),
        sa.Column("activity_id", sa.String(length=80), nullable=False),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("accuracy_m", sa.Float(), nullable=True),
        sa.Column("speed_mps", sa.Float(), nullable=True),
        sa.Column("heading", sa.Float(), nullable=True),
        sa.Column("distance_m", sa.Float(), nullable=False, server_default="0"),
        sa.Column("duration_seconds", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("activity_type", sa.String(length=16), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )


def downgrade() -> None:
    op.drop_table("live_positions")
    op.drop_table("spectator_requests")
