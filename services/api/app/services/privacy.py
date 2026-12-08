from __future__ import annotations

import h3
from datetime import datetime

from app.core.types import GpsPoint
from app.services.geo import haversine_m


from sqlalchemy.orm import Session

from app.db.models import ZoneCellModel


def sweep_cells_into_privacy_zone(
    db: Session, user_id: str, center_lat: float, center_lng: float, radius_m: float
) -> int:
    """Retroactively mark the user's existing owned cells private when their
    centre falls inside the given zone. Returns the number swept. Runs
    synchronously — MVP users have at most a few hundred cells."""
    center = GpsPoint(lat=center_lat, lng=center_lng, timestamp=datetime.now())
    swept = 0
    rows = db.query(ZoneCellModel).filter(ZoneCellModel.owner_user_id == user_id).all()
    for cell in rows:
        if cell.privacy_status == "private":
            continue
        lat, lng = h3.cell_to_latlng(cell.h3_cell_id)
        point = GpsPoint(lat=lat, lng=lng, timestamp=center.timestamp)
        if haversine_m(point, center) <= radius_m:
            cell.privacy_status = "private"
            swept += 1
    if swept:
        db.commit()
    return swept


def cells_inside_privacy_zones(cells: set[str], zones: list[tuple[float, float, float]]) -> set[str]:
    hidden: set[str] = set()
    for cell in cells:
        lat, lng = h3.cell_to_latlng(cell)
        point = GpsPoint(lat=lat, lng=lng, timestamp=datetime.now())
        for zone_lat, zone_lng, radius_m in zones:
            center = GpsPoint(lat=zone_lat, lng=zone_lng, timestamp=point.timestamp)
            if haversine_m(point, center) <= radius_m:
                hidden.add(cell)
                break
    return hidden
