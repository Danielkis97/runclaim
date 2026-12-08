from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0037"
down_revision = "0036"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("streak_grace_used_month", sa.String(7), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "streak_grace_used_month")
