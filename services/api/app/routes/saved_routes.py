from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.models import Activity, GpsPointModel, SavedRoute, User, now_utc
from app.db.session import get_db
from app.services.auth import get_current_user

router = APIRouter(prefix="/saved-routes", tags=["saved_routes"])


class SavedRoutePoint(BaseModel):
    lat: float
    lng: float


class CreateSavedRouteBody(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    polyline: list[SavedRoutePoint] = Field(min_length=2, max_length=5000)
    distance_m: float = Field(default=0.0, ge=0)
    source_activity_id: str | None = Field(default=None, max_length=80)


@router.post("", status_code=201)
def create_saved_route(
    payload: CreateSavedRouteBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    row = SavedRoute(
        user_id=user.id,
        name=payload.name.strip(),
        polyline_json=json.dumps([[p.lat, p.lng] for p in payload.polyline]),
        distance_m=float(payload.distance_m),
        source_activity_id=payload.source_activity_id,
        created_at=now_utc(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialise(row)


class SaveFromActivityBody(BaseModel):
    activity_id: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=120)


@router.post("/from-activity", status_code=201)
def save_from_activity(
    payload: SaveFromActivityBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Convenience: turn an existing owned activity into a saved-route row
    by pulling the cleaned GPS-point sequence from gps_points."""
    candidates = [payload.activity_id, f"{user.id}:{payload.activity_id}"]
    activity = (
        db.query(Activity)
        .filter(Activity.id.in_(candidates), Activity.user_id == user.id)
        .first()
    )
    if activity is None:
        raise HTTPException(status_code=404, detail="activity_not_found")
    points = (
        db.query(GpsPointModel)
        .filter(GpsPointModel.activity_id == activity.id)
        .order_by(GpsPointModel.timestamp.asc())
        .all()
    )
    if len(points) < 2:
        raise HTTPException(status_code=400, detail="activity_has_no_track")
    row = SavedRoute(
        user_id=user.id,
        name=payload.name.strip(),
        polyline_json=json.dumps([[p.lat, p.lng] for p in points]),
        distance_m=float(activity.distance_m or 0),
        source_activity_id=activity.id,
        created_at=now_utc(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialise(row)


@router.get("")
def list_saved_routes(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    rows = (
        db.query(SavedRoute)
        .filter(SavedRoute.user_id == user.id)
        .order_by(SavedRoute.created_at.desc())
        .all()
    )
    return {"items": [_serialise(row) for row in rows]}


@router.get("/{route_id}")
def get_saved_route(
    route_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    row = db.get(SavedRoute, route_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="route_not_found")
    return _serialise(row, include_polyline=True)


@router.delete("/{route_id}", status_code=204)
def delete_saved_route(
    route_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    row = db.get(SavedRoute, route_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="route_not_found")
    db.delete(row)
    db.commit()
    return Response(status_code=204)


def _serialise(row: SavedRoute, include_polyline: bool = False) -> dict:
    out = {
        "id": row.id,
        "name": row.name,
        "distance_m": float(row.distance_m or 0),
        "source_activity_id": row.source_activity_id,
        "created_at": row.created_at.isoformat(),
    }
    if include_polyline:
        try:
            pts = json.loads(row.polyline_json)
        except (ValueError, TypeError):
            pts = []
        out["polyline"] = [{"lat": float(p[0]), "lng": float(p[1])} for p in pts]
    return out
