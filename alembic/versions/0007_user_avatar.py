from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Stored as a data URI (`data:image/jpeg;base64,...`) or a remote URL.
    # We keep it on the user row instead of a separate avatars table because
    # the image is downscaled to ~256 px on the client before upload, so the
    # payload is small and we don't need a CDN for the MVP.
    op.add_column("users", sa.Column("avatar_url", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "avatar_url")
