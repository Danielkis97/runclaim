from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0045"
down_revision = "0044"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Strava access/refresh tokens are stored Fernet-encrypted (services/
    # token_crypto.py). Widen VARCHAR(255) -> TEXT so a longer Strava token can
    # never truncate the ciphertext on Postgres (a 128+ char plaintext encrypts
    # past 255). batch mode keeps this SQLite-compatible (the test DB) as well as
    # Postgres (production).
    with op.batch_alter_table("strava_links") as batch_op:
        batch_op.alter_column(
            "access_token",
            existing_type=sa.String(length=255),
            type_=sa.Text(),
            existing_nullable=False,
        )
        batch_op.alter_column(
            "refresh_token",
            existing_type=sa.String(length=255),
            type_=sa.Text(),
            existing_nullable=False,
        )


def downgrade() -> None:
    with op.batch_alter_table("strava_links") as batch_op:
        batch_op.alter_column(
            "access_token",
            existing_type=sa.Text(),
            type_=sa.String(length=255),
            existing_nullable=False,
        )
        batch_op.alter_column(
            "refresh_token",
            existing_type=sa.Text(),
            type_=sa.String(length=255),
            existing_nullable=False,
        )
