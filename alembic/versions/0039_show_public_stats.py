from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0039"
down_revision = "0038"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Opt-in flag controlling whether strangers (non-friends) who can view a
    # public profile also see its lifetime stats block. Default False so the
    # numbers stay private until the user chooses to surface them; self and
    # accepted friends always see stats regardless.
    op.add_column(
        "users",
        sa.Column("show_public_stats", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("users", "show_public_stats")
