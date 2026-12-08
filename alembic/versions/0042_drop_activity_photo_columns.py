from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0042"
down_revision = "0041"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("activities") as batch:
        batch.drop_column("photo_url")
        batch.drop_column("photo_caption")


def downgrade() -> None:
    with op.batch_alter_table("activities") as batch:
        batch.add_column(sa.Column("photo_url", sa.Text(), nullable=True))
        batch.add_column(sa.Column("photo_caption", sa.String(length=280), nullable=True))
