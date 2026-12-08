from __future__ import annotations

from app.core.types import ActivityType, GpsPoint
from app.services.pipeline import analyze_route


def build_debug_report(points: list[GpsPoint], activity_type: ActivityType = ActivityType.JOG, capture_counts: dict | None = None, points_awarded: int = 0) -> dict:
    result = analyze_route(points, activity_type)
    route = result["route"]
    zone = result["zone"]
    counts = capture_counts or {}
    return {
        "route_point_count": len(points),
        "cleaned_point_count": len(route.points),
        "removed_outlier_count": route.removed_outliers,
        "backend_distance_m": route.distance_m,
        "max_speed_kmh": route.max_speed_kmh,
        "gps_quality_score": route.gps_quality_score,
        "anti_cheat_score": result["anti_cheat_score"],
        "anti_cheat_label": _label(result["anti_cheat_score"]),
        "loop_detected": bool(zone.polygon_lng_lat),
        "invalid_reason": zone.invalid_reason,
        "area_m2": zone.area_m2,
        "h3_cell_count": len(result["h3_cells"]),
        "capture_score": result["capture_score"],
        "capture_event_counts": counts,
        "protected_blocked_count": counts.get("protected_cells_blocked", 0),
        "privacy_cell_count": counts.get("private_cells", 0),
        "leaderboard_points_awarded": points_awarded,
    }


def _label(score: int) -> str:
    if score >= 90:
        return "verified"
    if score >= 75:
        return "valid"
    if score >= 70:
        return "reduced"
    return "not_eligible"
