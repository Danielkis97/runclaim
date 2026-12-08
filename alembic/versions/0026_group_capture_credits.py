from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0026"
down_revision = "0025"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # When a group co-member is nearby (same H3 cell within 60 s) at the
    # moment another member captures it, we record a credit here. Cell
    # ownership stays single-owner (the actual capturer); this table is
    # purely for stats / achievements so the social "we did it together"
    # flavour shows up without inflating points.
    op.create_table(
        "group_capture_credits",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("capture_event_id", sa.Integer(), nullable=False),
        sa.Column("co_user_id", sa.String(), nullable=False),
        sa.Column("group_id", sa.Integer(), nullable=False),
        sa.Column("h3_cell_id", sa.String(), nullable=False),
        sa.Column("credited_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["capture_event_id"], ["capture_events.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["co_user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["group_id"], ["run_groups.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("capture_event_id", "co_user_id", name="uq_group_credit_pair"),
        sa.Index("ix_group_capture_credits_co_user", "co_user_id"),
    )


def downgrade() -> None:
    op.drop_table("group_capture_credits")
