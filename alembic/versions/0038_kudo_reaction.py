from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0038"
down_revision = "0037"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "kudos",
        sa.Column("reaction", sa.String(8), nullable=False, server_default="clap"),
    )


def downgrade() -> None:
    op.drop_column("kudos", "reaction")
