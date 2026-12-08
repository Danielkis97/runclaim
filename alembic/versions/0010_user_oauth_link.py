from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # OAuth-linked accounts have provider + subject from the issuer; password
    # remains NULL. The combination must be unique so the same Apple ID
    # cannot map to two RunClaim accounts. SQLite does not support ALTER for
    # constraints, so we use batch mode which copies-renames the table.
    with op.batch_alter_table("users", recreate="auto") as batch:
        batch.add_column(sa.Column("oauth_provider", sa.String(length=16), nullable=True))
        batch.add_column(sa.Column("oauth_subject", sa.String(length=255), nullable=True))
        batch.create_unique_constraint(
            "uq_users_oauth_provider_subject", ["oauth_provider", "oauth_subject"]
        )


def downgrade() -> None:
    with op.batch_alter_table("users", recreate="auto") as batch:
        batch.drop_constraint("uq_users_oauth_provider_subject", type_="unique")
        batch.drop_column("oauth_subject")
        batch.drop_column("oauth_provider")
