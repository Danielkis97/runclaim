from __future__ import annotations

from statistics import median

from app.core.config import MAX_ALLOWED_GPS_ACCURACY_M
from app.core.types import CleanedRoute, GpsPoint
from app.services.geo import haversine_m


def clean_route(points: list[GpsPoint]) -> CleanedRoute:
    ordered = sorted(points, key=lambda p: p.timestamp)
    deduped: list[GpsPoint] = []
    seen = set()
    for point in ordered:
        key = (point.timestamp, round(point.lat, 7), round(point.lng, 7))
        if key not in seen:
            deduped.append(point)
            seen.add(key)

    cleaned: list[GpsPoint] = []
    removed = 0
    segment_speeds: list[float] = []
    distance = 0.0
    moving_seconds = 0.0

    for point in deduped:
        if not cleaned:
            cleaned.append(point)
            continue
        prev = cleaned[-1]
        dt = max((point.timestamp - prev.timestamp).total_seconds(), 0)
        if dt == 0:
            removed += 1
            continue
        seg_m = haversine_m(prev, point)
        speed_kmh = (seg_m / dt) * 3.6
        isolated_bad = speed_kmh > 30 and point.accuracy_m > 25
        if isolated_bad:
            removed += 1
            continue
        cleaned.append(point)
        distance += seg_m
        segment_speeds.append(speed_kmh)
        # Moving time is the sum of the durations of segments where the user was
        # actually moving (>= 1 km/h). Accumulating dt here is the only place we
        # still have it; without this, moving_duration just echoed total
        # elapsed time and never reflected pauses.
        if speed_kmh >= 1.0:
            moving_seconds += dt

    duration = int((cleaned[-1].timestamp - cleaned[0].timestamp).total_seconds()) if len(cleaned) > 1 else 0
    moving_duration = int(moving_seconds)
    # Pause ratio is the fraction of TIME spent stopped, not the fraction of
    # segments. Counting segments made the anti-cheat penalty depend on GPS
    # sampling density: a 100 s pause logged as 10 dense low-speed segments
    # looked far more "paused" than the same pause logged as 1 sparse segment,
    # so identical runs scored differently. moving_seconds / duration is sample-
    # rate independent. (Clamp: int(duration) can truncate just below the summed
    # float dt, which would otherwise push the ratio slightly negative.)
    pause_ratio = max(0.0, min(1.0, 1 - (moving_seconds / duration))) if duration > 0 else 1
    avg_speed = (distance / duration) * 3.6 if duration > 0 else 0
    max_speed = max(segment_speeds, default=0)
    med_accuracy = median([p.accuracy_m for p in cleaned]) if cleaned else 999
    gps_quality = max(0.0, min(100.0, 100 - max(0, med_accuracy - 10) * 2 - removed * 5))
    if med_accuracy > MAX_ALLOWED_GPS_ACCURACY_M:
        gps_quality = min(gps_quality, 40.0)

    return CleanedRoute(
        points=cleaned,
        removed_outliers=removed,
        distance_m=distance,
        duration_seconds=duration,
        moving_duration_seconds=moving_duration,
        avg_speed_kmh=avg_speed,
        max_speed_kmh=max_speed,
        pause_ratio=pause_ratio,
        gps_quality_score=gps_quality,
    )
