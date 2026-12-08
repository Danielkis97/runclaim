from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0032"
down_revision = "0031"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Many-to-many between activities and tags. Tags are per-user (so "Tempo"
    # on Alice's activities doesn't collide with Bob's "Tempo"), name kept
    # short and case-insensitive at read time.
    op.create_table(
        "activity_tags",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("activity_id", sa.String(), nullable=False),
        sa.Column("user_id", sa.String(), nullable=False),
        sa.Column("name", sa.String(length=40), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["activity_id"], ["activities.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("activity_id", "name", name="uq_activity_tag_pair"),
        sa.Index("ix_activity_tags_user", "user_id"),
    )


def downgrade() -> None:
    op.drop_table("activity_tags")
