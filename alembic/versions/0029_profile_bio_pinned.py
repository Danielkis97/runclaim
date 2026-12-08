from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0029"
down_revision = "0028"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Short freeform profile text. Capped at 280 chars (Twitter-ish), no
    # rich text. Avatar already exists as users.avatar_url (data URI).
    op.add_column("users", sa.Column("bio", sa.String(length=280), nullable=True))
    # Optional pinned activity_id surfaced at the top of the public profile.
    op.add_column("users", sa.Column("pinned_activity_id", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "pinned_activity_id")
    op.drop_column("users", "bio")
