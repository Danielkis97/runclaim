from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0033"
down_revision = "0032"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Single boolean role flag — admin gates moderation endpoints. We don't
    # need a full RBAC system yet; one user can mark another via the CLI
    # tool (services/api/app/tools/grant_admin.py) once the first user has
    # been promoted directly in Postgres.
    op.add_column(
        "users",
        sa.Column("is_admin", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("users", "is_admin")
