from __future__ import annotations

import json

from sqlalchemy.orm import Session

from app.core.config import H3_RESOLUTION
from app.core.types import CleanedRoute, DetectedZone, GpsPoint
from app.db.models import Activity, DetectedZoneModel, GpsPointModel, User


def get_or_create_user(db: Session, user_id: str) -> User:
    user = db.get(User, user_id)
    if user:
        return user
    user = User(id=user_id, username=user_id)
    db.add(user)
    db.flush()
    return user


def save_activity(
    db: Session,
    activity_id: str,
    user_id: str,
    activity_type: str,
    started_at,
    ended_at,
    route: CleanedRoute,
    anti_cheat_score: int,
    zone: DetectedZone,
    is_valid_for_capture: bool,
    analysis_status: str,
) -> Activity:
    avg_pace = round(route.duration_seconds / (route.distance_m / 1000)) if route.distance_m > 0 else 0
    activity = Activity(
        id=activity_id,
        user_id=user_id,
        type=activity_type,
        started_at=started_at,
        ended_at=ended_at,
        duration_seconds=route.duration_seconds,
        moving_duration_seconds=route.moving_duration_seconds,
        distance_m=route.distance_m,
        avg_speed_kmh=route.avg_speed_kmh,
        max_speed_kmh=route.max_speed_kmh,
        avg_pace_sec_km=avg_pace,
        pause_ratio=route.pause_ratio,
        gps_quality_score=route.gps_quality_score,
        sensor_quality_score=None,
        anti_cheat_score=anti_cheat_score,
        claim_integrity=zone.claim_integrity,
        is_valid_for_capture=is_valid_for_capture,
        analysis_status=analysis_status,
        invalid_reason=zone.invalid_reason,
    )
    db.merge(activity)
    db.flush()
    return activity


def save_gps_points(db: Session, activity_id: str, points: list[GpsPoint]) -> None:
    db.query(GpsPointModel).filter(GpsPointModel.activity_id == activity_id).delete()
    db.add_all([
        GpsPointModel(
            activity_id=activity_id,
            lat=point.lat,
            lng=point.lng,
            timestamp=point.timestamp,
            accuracy_m=point.accuracy_m,
            altitude_m=point.altitude_m,
            speed_mps=point.speed_mps,
            heading=point.heading,
            provider=point.provider,
            is_outlier=point.is_outlier,
        )
        for point in points
    ])


def save_detected_zone(db: Session, activity_id: str, user_id: str, zone: DetectedZone, cell_count: int, capture_score: float) -> DetectedZoneModel | None:
    if not zone.polygon_lng_lat:
        return None
    model = DetectedZoneModel(
        activity_id=activity_id,
        user_id=user_id,
        polygon=json.dumps(zone.polygon_lng_lat),
        area_m2=zone.area_m2,
        perimeter_m=zone.perimeter_m,
        h3_resolution=H3_RESOLUTION,
        cell_count=cell_count,
        claim_integrity=zone.claim_integrity,
        capture_score=capture_score,
        is_valid=zone.is_valid,
        invalid_reason=zone.invalid_reason,
    )
    db.add(model)
    db.flush()
    return model
