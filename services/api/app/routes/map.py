from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.config import MAP_BBOX_MAX_DEGREES_AREA
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.map_service import cell_detail, cells_in_bbox, map_summary

router = APIRouter(prefix="/map", tags=["map"])


@router.get("/cells")
def get_map_cells(bbox: str = Query(...), db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    return {"cells": cells_in_bbox(db, _parse_bbox(bbox), user.id)}


@router.get("/cells/{h3_cell_id}")
def get_map_cell(h3_cell_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    detail = cell_detail(db, h3_cell_id, user.id)
    if not detail:
        raise HTTPException(status_code=404, detail="cell_not_found")
    return detail


@router.get("/summary")
def get_map_summary(bbox: str = Query(...), db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    return map_summary(db, _parse_bbox(bbox), user.id)


def _parse_bbox(value: str) -> tuple[float, float, float, float]:
    raw_parts = value.split(",")
    if len(raw_parts) != 4:
        raise HTTPException(status_code=400, detail="bbox_must_be_minLng_minLat_maxLng_maxLat")
    try:
        parts = [float(part) for part in raw_parts]
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="bbox_values_must_be_numbers") from exc
    min_lng, min_lat, max_lng, max_lat = parts
    if min_lng >= max_lng or min_lat >= max_lat:
        raise HTTPException(status_code=400, detail="bbox_min_must_be_less_than_max")
    if not (-180 <= min_lng <= 180 and -180 <= max_lng <= 180 and -90 <= min_lat <= 90 and -90 <= max_lat <= 90):
        raise HTTPException(status_code=400, detail="bbox_coordinates_out_of_range")
    if (max_lng - min_lng) * (max_lat - min_lat) > MAP_BBOX_MAX_DEGREES_AREA:
        raise HTTPException(status_code=400, detail="bbox_too_large")
    return min_lng, min_lat, max_lng, max_lat
