from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("password_hash", sa.String(), nullable=True))
    op.add_column("users", sa.Column("display_name", sa.String(), nullable=True))
    op.add_column("users", sa.Column("public_profile", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("users", sa.Column("anonymous_leaderboard", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_username", "users", ["username"], unique=True)
    op.create_index("ix_privacy_zones_user_id", "privacy_zones", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_privacy_zones_user_id", table_name="privacy_zones")
    op.drop_index("ix_users_username", table_name="users")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_column("users", "anonymous_leaderboard")
    op.drop_column("users", "public_profile")
    op.drop_column("users", "display_name")
    op.drop_column("users", "password_hash")
