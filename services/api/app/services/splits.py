"""Per-km splits from raw GPS points.

We accumulate haversine distance between consecutive points and emit a
split row each time the running total crosses a 1 km boundary. Speed is
the segment's distance / segment-duration. The last (partial) split is
included with `partial: true` if the trailing distance is non-trivial.

The pace-zone bucket (1-5) is computed off the segment's average pace,
calibrated against the user's overall pace for the activity — zone 3 is
"around average", 1 is much slower, 5 is much faster. This means the
colour gradient is meaningful per-run instead of needing a fixed
per-user pace bank.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from math import asin, cos, radians, sin, sqrt

from app.db.models import GpsPointModel


SPLIT_DISTANCE_M = 1000.0
MIN_PARTIAL_M = 150.0


@dataclass(frozen=True)
class Split:
    index: int
    distance_m: float
    duration_s: float
    avg_speed_mps: float
    avg_pace_sec_km: float
    pace_zone: int  # 1..5; lower = slower
    partial: bool
    started_at: str | None


def compute_splits(points: list[GpsPointModel]) -> list[Split]:
    if len(points) < 2:
        return []

    # Pass 1: total distance + total duration so we can compute the
    # reference pace for zone-bucketing.
    total_distance = 0.0
    prev = points[0]
    for p in points[1:]:
        total_distance += _haversine_m(prev.lat, prev.lng, p.lat, p.lng)
        prev = p
    total_duration = max(1.0, _seconds_between(points[0].timestamp, points[-1].timestamp))
    overall_pace_sec_km = (total_duration / max(1.0, total_distance / 1000.0)) if total_distance > 0 else 0

    # Pass 2: emit a Split each time we cross another 1km boundary.
    splits: list[Split] = []
    bucket_distance = 0.0
    bucket_start_ts = points[0].timestamp
    bucket_start_p = points[0]
    bucket_index = 1
    prev = points[0]

    for p in points[1:]:
        leg_distance = _haversine_m(prev.lat, prev.lng, p.lat, p.lng)
        bucket_distance += leg_distance
        prev = p
        while bucket_distance >= SPLIT_DISTANCE_M:
            # We've crossed a km mark — the split is from bucket_start to
            # roughly here. Use leg-end timestamp as the split end; close
            # enough for MVP visualisation.
            duration = max(0.1, _seconds_between(bucket_start_ts, p.timestamp))
            split_distance = SPLIT_DISTANCE_M  # by definition
            avg_speed = split_distance / duration
            pace_sec_km = duration  # 1 km / duration seconds
            zone = _pace_zone(pace_sec_km, overall_pace_sec_km)
            splits.append(Split(
                index=bucket_index,
                distance_m=split_distance,
                duration_s=duration,
                avg_speed_mps=avg_speed,
                avg_pace_sec_km=pace_sec_km,
                pace_zone=zone,
                partial=False,
                started_at=_iso(bucket_start_ts),
            ))
            bucket_index += 1
            bucket_distance -= SPLIT_DISTANCE_M
            bucket_start_ts = p.timestamp
            bucket_start_p = p

    # Trailing partial split if we walked beyond a meaningful threshold.
    if bucket_distance >= MIN_PARTIAL_M:
        duration = max(0.1, _seconds_between(bucket_start_ts, points[-1].timestamp))
        pace_sec_km = duration / (bucket_distance / 1000.0)
        splits.append(Split(
            index=bucket_index,
            distance_m=bucket_distance,
            duration_s=duration,
            avg_speed_mps=bucket_distance / duration,
            avg_pace_sec_km=pace_sec_km,
            pace_zone=_pace_zone(pace_sec_km, overall_pace_sec_km),
            partial=True,
            started_at=_iso(bucket_start_ts),
        ))

    return splits


def _pace_zone(split_pace: float, reference: float) -> int:
    """Bucket the split's pace relative to the activity average.
    Zone 5 = much faster, zone 1 = much slower. We use 8% bands so a
    fairly even-paced run lands mostly in zone 3."""
    if reference <= 0 or split_pace <= 0:
        return 3
    ratio = split_pace / reference  # >1 means slower
    if ratio < 0.92:
        return 5
    if ratio < 0.97:
        return 4
    if ratio < 1.03:
        return 3
    if ratio < 1.08:
        return 2
    return 1


def _haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6_371_000.0
    a = (
        sin(radians(lat2 - lat1) / 2) ** 2
        + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ** 2
    )
    return 2 * r * asin(min(1.0, sqrt(a)))


def _seconds_between(start: datetime | None, end: datetime | None) -> float:
    if start is None or end is None:
        return 0.0
    return (end - start).total_seconds()


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None
