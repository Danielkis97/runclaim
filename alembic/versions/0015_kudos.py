from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # One kudo per (activity_id, user_id) — the unique constraint enforces
    # the "single thumb-up per user" rule. A second tap simply finds the
    # existing row and the route can choose to delete it (toggle).
    op.create_table(
        "kudos",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("activity_id", sa.String(), sa.ForeignKey("activities.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("activity_id", "user_id", name="uq_kudos_activity_user"),
    )
    op.create_index("ix_kudos_activity_id", "kudos", ["activity_id"])
    op.create_index("ix_kudos_user_id", "kudos", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_kudos_user_id", table_name="kudos")
    op.drop_index("ix_kudos_activity_id", table_name="kudos")
    op.drop_table("kudos")
