from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0027"
down_revision = "0026"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Comma-separated category codes the user has muted. Empty / NULL = all
    # categories enabled. Stored on User to keep things flat — we never need
    # to query "users who muted category X" so a JSON-like list field on the
    # user row is enough.
    op.add_column(
        "users",
        sa.Column("muted_push_categories", sa.String(length=255), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "muted_push_categories")
