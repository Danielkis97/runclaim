from __future__ import annotations

from app.core.config import (
    CAPTURE_ANTI_CHEAT_MIN,
    H3_RESOLUTION,
    MIN_RUN_DISTANCE_M,
    MIN_RUN_DURATION_SECONDS,
    MIN_WALK_DISTANCE_M,
    MIN_WALK_DURATION_SECONDS,
    dev_no_activity_limits,
)
from app.core.types import ActivityType, GpsPoint
from app.services.anti_cheat import anti_cheat_score
from app.services.h3_service import polygon_to_h3_cells
from app.services.loop_detection import detect_best_loop
from app.services.route_cleaning import clean_route
from app.services.scoring import capture_score
from app.services.touch_capture import detect_touch_cells, TOUCH_CAPTURE_SCORE_MULTIPLIER


def analyze_route(points: list[GpsPoint], activity_type: ActivityType = ActivityType.JOG) -> dict:
    route = clean_route(points)
    anti_cheat = anti_cheat_score(route)

    # Touch-capture branch — walks with cells claimed via physical dwell. No
    # closed-loop required; we build a fake "zone" from the bounding hull of
    # the touched cells so the existing downstream serialisation keeps working.
    if activity_type == ActivityType.WALK_CAPTURE:
        from app.core.types import DetectedZone
        cells = detect_touch_cells(route)
        bypass = dev_no_activity_limits()
        eligible = len(cells) > 0 if bypass else (
            _meets_activity_minimums(route, activity_type)
            and anti_cheat >= CAPTURE_ANTI_CHEAT_MIN
            and len(cells) > 0
        )
        # capture_score for touch captures uses a flat area proxy = cell count
        # times a reasonable per-cell footprint, then a 0.5x multiplier so
        # touch-mode rewards stay below loop-mode rewards (no pay-to-win).
        per_cell_area_m2 = 12000.0  # rough H3 res-9 cell area
        score = (
            capture_score(per_cell_area_m2 * len(cells), activity_type, 1.0, 1.0, anti_cheat) * TOUCH_CAPTURE_SCORE_MULTIPLIER
            if eligible
            else 0.0
        )
        empty_zone = DetectedZone(
            polygon_lng_lat=[],
            area_m2=0.0,
            perimeter_m=0.0,
            claim_integrity=1.0,
            is_valid=eligible,
            invalid_reason=None if eligible else "touch_capture_below_minimums",
        )
        return {
            "route": route,
            "anti_cheat_score": anti_cheat,
            "zone": empty_zone,
            "is_capture_eligible": eligible,
            "capture_score": score,
            "h3_cells": cells,
            "capture_mode": "touch",
        }

    zone = detect_best_loop(route)
    # Dev override: bypass duration/distance/anti-cheat minimums entirely so
    # on-device smoke-tests don't need a full 5-minute run to capture a cell.
    # Gated on env var; never enabled in production.
    bypass = dev_no_activity_limits()
    eligible = (
        _meets_activity_minimums(route, activity_type)
        and zone.is_valid
        and anti_cheat >= CAPTURE_ANTI_CHEAT_MIN
    ) if not bypass else zone.is_valid
    score = capture_score(zone.area_m2, activity_type, 1.0, zone.claim_integrity, anti_cheat) if eligible else 0.0
    cells = polygon_to_h3_cells(zone.polygon_lng_lat, H3_RESOLUTION) if eligible else set()
    return {
        "route": route,
        "anti_cheat_score": anti_cheat,
        "zone": zone,
        "is_capture_eligible": eligible,
        "capture_score": score,
        "h3_cells": cells,
        "capture_mode": "loop",
    }


def _meets_activity_minimums(route, activity_type: ActivityType) -> bool:
    if activity_type in {ActivityType.WALK, ActivityType.POWER_WALK, ActivityType.WALK_CAPTURE}:
        return route.duration_seconds >= MIN_WALK_DURATION_SECONDS and route.distance_m >= MIN_WALK_DISTANCE_M
    return route.duration_seconds >= MIN_RUN_DURATION_SECONDS and route.distance_m >= MIN_RUN_DISTANCE_M
