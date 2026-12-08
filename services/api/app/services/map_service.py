from __future__ import annotations

import json
from datetime import datetime, timezone

import h3
from sqlalchemy.orm import Session

from app.db.models import User, ZoneCellModel
from app.core.config import MAX_MAP_CELLS_RETURNED
from app.repositories.zone_cell_repository import cells_in_bbox as _cells_in_bbox_query, touch_cell_status
from app.services.persistent_ownership import effective_cell_status


def cells_in_bbox(db: Session, bbox: tuple[float, float, float, float], requester_id: str | None = None) -> list[dict]:
    min_lng, min_lat, max_lng, max_lat = bbox
    now = datetime.now(timezone.utc)
    # Filter + cap in SQL on the (lat, lng) index instead of loading every cell
    # and computing h3->latlng in Python. lat/lng store the cell centre, so this
    # is the same "centre inside bbox" predicate as before.
    matching = _cells_in_bbox_query(db, min_lat, max_lat, min_lng, max_lng, MAX_MAP_CELLS_RETURNED)
    owner_meta = _owner_meta_for(db, matching)
    return [cell_to_response(cell, now, requester_id, owner_meta) for cell in matching]


def cell_detail(db: Session, h3_cell_id: str, requester_id: str | None = None) -> dict | None:
    cell = db.get(ZoneCellModel, h3_cell_id)
    if cell is None:
        return None
    owner_meta = _owner_meta_for(db, [cell])
    return cell_to_response(cell, datetime.now(timezone.utc), requester_id, owner_meta)


def map_summary(db: Session, bbox: tuple[float, float, float, float], requester_id: str | None = None) -> dict:
    cells = cells_in_bbox(db, bbox, requester_id)
    return {
        "total_cells": len(cells),
        "own_cells": sum(1 for cell in cells if cell["owner_is_current_user"]),
        "protected_cells": sum(1 for cell in cells if cell["status"] == "protected"),
        "vulnerable_cells": sum(1 for cell in cells if cell["status"] == "vulnerable"),
        "decayed_cells": sum(1 for cell in cells if cell["status"] == "decayed"),
        "private_cells": sum(1 for cell in cells if cell["status"] == "private" or cell["privacy_status"]),
    }


def _owner_meta_for(db: Session, cells: list[ZoneCellModel]) -> dict[str, tuple[str | None, str | None, bool]]:
    """Bulk-fetch (team_color, region_code, anonymized) for every distinct owner
    in `cells` so cell_to_response can decorate / redact without an N+1 query.
    `anonymized` reflects the owner's privacy_defaults.territoryPublicAnonymized."""
    owner_ids = {cell.owner_user_id for cell in cells if cell.owner_user_id}
    if not owner_ids:
        return {}
    rows = (
        db.query(User.id, User.team_color, User.region_code, User.privacy_defaults)
        .filter(User.id.in_(list(owner_ids)))
        .all()
    )
    out: dict[str, tuple[str | None, str | None, bool]] = {}
    for row in rows:
        anonymized = False
        if row.privacy_defaults:
            try:
                anonymized = bool(json.loads(row.privacy_defaults).get("territoryPublicAnonymized"))
            except (ValueError, TypeError):
                anonymized = False
        out[row.id] = (row.team_color, row.region_code, anonymized)
    return out


def cell_to_response(
    cell: ZoneCellModel,
    now: datetime,
    requester_id: str | None = None,
    owner_meta: dict[str, tuple[str | None, str | None, bool]] | None = None,
) -> dict:
    status, multiplier = effective_cell_status(cell, now)
    if cell.privacy_status:
        status = "private"
    touch_cell_status(cell, status, multiplier, now)
    boundary = [(lng, lat) for lat, lng in h3.cell_to_boundary(cell.h3_cell_id)]
    lat, lng = h3.cell_to_latlng(cell.h3_cell_id)
    is_owner = bool(requester_id and cell.owner_user_id == requester_id)
    public_owner_id = cell.owner_user_id
    label = "You" if is_owner else "Other runner"
    team_color: str | None = None
    region_code: str | None = None
    anonymized = False
    if owner_meta and cell.owner_user_id:
        team_color, region_code, anonymized = owner_meta.get(cell.owner_user_id, (None, None, False))
    captured_at = cell.captured_at
    protected_until = cell.protected_until
    if status == "private":
        label = "Private"
        if not is_owner:
            public_owner_id = None
            team_color = None
            region_code = None
    elif anonymized and not is_owner:
        # Owner opted into territoryPublicAnonymized: strip IDENTITY
        # (owner id / team / region) and the precise capture TIMESTAMPS that
        # would reveal the owner's run schedule. We deliberately keep `status`
        # and the game values (base_value / multiplier / points_per_hour /
        # lifetime_owner_count) exposed: the territory game requires rivals to
        # see which cells are vulnerable/attackable, and hiding `status` would
        # turn anonymization into an attack-shield (unfair). Those fields don't
        # reveal identity or home location once id + timestamps are gone.
        public_owner_id = None
        team_color = None
        region_code = None
        captured_at = None
        protected_until = None
        label = "Other runner"
    return {
        "h3_cell_id": cell.h3_cell_id,
        "owner_user_id": public_owner_id,
        "owner_is_current_user": is_owner,
        "owner_team_color": team_color,
        "owner_region_code": region_code,
        "display_owner_label": label if cell.owner_user_id else "Neutral",
        "status": status,
        "captured_at": captured_at.isoformat() if captured_at else None,
        "protected_until": protected_until.isoformat() if protected_until else None,
        "current_multiplier": multiplier,
        "base_value": cell.base_value,
        "points_per_hour": cell.base_value * multiplier,
        "lifetime_owner_count": cell.lifetime_owner_count,
        "privacy_status": cell.privacy_status,
        "boundary": boundary,
        "center": {"lat": lat, "lng": lng},
    }
