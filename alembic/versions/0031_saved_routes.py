from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0031"
down_revision = "0030"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Routes the user has "saved for later". Each row carries a name + a
    # JSON-encoded polyline (list of [lat, lng]). Used to re-run a planned
    # route with the live-track ghost overlay we already have for friend
    # reruns.
    op.create_table(
        "saved_routes",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.String(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("polyline_json", sa.Text(), nullable=False),
        sa.Column("distance_m", sa.Float(), nullable=False, server_default="0"),
        # Optional source activity id when the user saved one of their own runs.
        sa.Column("source_activity_id", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )


def downgrade() -> None:
    op.drop_table("saved_routes")
