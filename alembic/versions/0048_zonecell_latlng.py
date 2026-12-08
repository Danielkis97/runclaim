from __future__ import annotations

import h3
from alembic import op
import sqlalchemy as sa

# NOTE: branches from 0047 alongside 0048 (notification dedup, PR #19) and
# 0048_spectator_unique (PR #28). When these land on main you'll have three heads
# at 0047 — collapse them with a single `alembic merge heads`. Distinct revision
# ids avoid a hard id collision in the meantime.
revision = "0048_zonecell_latlng"
down_revision = "0047"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("zone_cells", sa.Column("lat", sa.Float(), nullable=True))
    op.add_column("zone_cells", sa.Column("lng", sa.Float(), nullable=True))
    # Backfill the cached centre from each cell's (immutable) h3 id.
    conn = op.get_bind()
    rows = conn.execute(sa.text("SELECT h3_cell_id FROM zone_cells")).fetchall()
    for (h3_id,) in rows:
        lat, lng = h3.cell_to_latlng(h3_id)
        conn.execute(
            sa.text("UPDATE zone_cells SET lat = :lat, lng = :lng WHERE h3_cell_id = :id"),
            {"lat": lat, "lng": lng, "id": h3_id},
        )
    op.create_index("ix_zone_cells_lat_lng", "zone_cells", ["lat", "lng"])


def downgrade() -> None:
    op.drop_index("ix_zone_cells_lat_lng", table_name="zone_cells")
    op.drop_column("zone_cells", "lng")
    op.drop_column("zone_cells", "lat")
