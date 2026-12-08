from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Stored as JSON text — SQLAlchemy reads/writes via json.dumps so a plain
    # Text column keeps SQLite + Postgres on the same path. tracking_profile
    # is a short enum string ("battery_saver" | "balanced" | "high_accuracy").
    op.add_column("users", sa.Column("privacy_defaults", sa.Text(), nullable=True))
    op.add_column("users", sa.Column("tracking_profile", sa.String(length=32), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "tracking_profile")
    op.drop_column("users", "privacy_defaults")
