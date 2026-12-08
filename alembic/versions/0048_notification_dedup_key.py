from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0048"
down_revision = "0047"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Fire-once idempotency key for cron reminders. Nullable because every other
    # notification flow leaves it NULL; the unique index allows unlimited NULLs
    # (NULLs are distinct) but enforces single-send per non-null bucket key, so
    # an overlapping/hung cron can't double-push the same reminder.
    op.add_column(
        "notification_log",
        sa.Column("dedup_key", sa.String(length=96), nullable=True),
    )
    op.create_index(
        "uq_notification_log_dedup",
        "notification_log",
        ["dedup_key"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("uq_notification_log_dedup", table_name="notification_log")
    op.drop_column("notification_log", "dedup_key")
