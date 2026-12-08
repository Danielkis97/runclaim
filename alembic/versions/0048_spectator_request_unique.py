from __future__ import annotations

from alembic import op

# NOTE: This branches from 0047 alongside 0048 (notification dedup_key, PR #19).
# If both land on main you'll have two heads at 0047 — resolve with a one-line
# `alembic merge heads` migration (or renumber). A distinct revision id avoids a
# hard id collision in the meantime.
revision = "0048_spectator_unique"
down_revision = "0047"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Collapse any pre-existing duplicate (requester, runner) rows before adding
    # the constraint — keep the lowest id. Portable across SQLite and Postgres.
    op.execute(
        "DELETE FROM spectator_requests WHERE id NOT IN "
        "(SELECT min_id FROM (SELECT MIN(id) AS min_id FROM spectator_requests "
        "GROUP BY requester_id, runner_id) AS keep)"
    )
    op.create_index(
        "uq_spectator_request",
        "spectator_requests",
        ["requester_id", "runner_id"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("uq_spectator_request", table_name="spectator_requests")
