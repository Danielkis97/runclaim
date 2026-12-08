from __future__ import annotations

from alembic import op

revision = "0043"
down_revision = "0042"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "uq_kudo_activity_user",
        "kudos",
        ["activity_id", "user_id"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("uq_kudo_activity_user", table_name="kudos")
