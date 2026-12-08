from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Optional photo attached to the activity. Stored as a data URI (base64
    # JPEG ~256 px) so we don't need a CDN at MVP scale; same trade-off as
    # users.avatar_url. Caption is optional and capped to a tweet-ish length.
    op.add_column("activities", sa.Column("photo_url", sa.Text(), nullable=True))
    op.add_column("activities", sa.Column("photo_caption", sa.String(length=280), nullable=True))


def downgrade() -> None:
    op.drop_column("activities", "photo_caption")
    op.drop_column("activities", "photo_url")
