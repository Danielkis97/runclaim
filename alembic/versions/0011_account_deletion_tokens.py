from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Mirrors password_reset_tokens but for account-deletion confirmation.
    # Issuing a token requires the user to already be authenticated, so we
    # don't worry about leaking existence; we only want a second factor
    # (access to the email inbox) before irreversibly deleting the account.
    op.create_table(
        "account_deletion_tokens",
        sa.Column("token", sa.String(length=64), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_account_deletion_tokens_user_id", "account_deletion_tokens", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_account_deletion_tokens_user_id", table_name="account_deletion_tokens")
    op.drop_table("account_deletion_tokens")
