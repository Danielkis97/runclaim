from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0018"
down_revision = "0017"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ISO-3166-2 region codes (e.g. "DE-BE" for Berlin). 6 chars covers
    # `DE-NW`, `AT-9`, etc. Nullable because legacy rows + non-GPS regions
    # can't be classified.
    op.add_column("users", sa.Column("region_code", sa.String(length=6), nullable=True))
    op.add_column("activities", sa.Column("region_code", sa.String(length=6), nullable=True))


def downgrade() -> None:
    op.drop_column("activities", "region_code")
    op.drop_column("users", "region_code")
