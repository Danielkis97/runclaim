from __future__ import annotations

# Merge migration: the audit PRs introduced three migrations that each branch
# from 0047 (0048 notification dedup_key, 0048_spectator_unique, and
# 0048_zonecell_latlng). This collapses the three heads back into a single
# linear history. No schema changes of its own.
revision = "0049"
down_revision = ("0048", "0048_spectator_unique", "0048_zonecell_latlng")
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
