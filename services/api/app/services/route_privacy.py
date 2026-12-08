"""Polyline privacy helpers — trimming the start/end of a SHARED route so the
exact home/work address (typically GPS point #0 and the final point) is never
exposed to other users. Owner-only exports are NOT trimmed; this is only for
routes shared with someone else."""
from __future__ import annotations

from datetime import datetime
from typing import TypeVar

from app.core.types import GpsPoint
from app.services.geo import haversine_m

HIDE_START_END_METERS = 500.0

_SENTINEL_TS = datetime(2000, 1, 1)
T = TypeVar("T")


def _dist(a, b) -> float:
    # a, b expose .lat / .lng. Timestamp is irrelevant to distance; use a
    # constant so any lat/lng-bearing object works (GpsPointModel rows, stubs).
    return haversine_m(
        GpsPoint(lat=a.lat, lng=a.lng, timestamp=_SENTINEL_TS),
        GpsPoint(lat=b.lat, lng=b.lng, timestamp=_SENTINEL_TS),
    )


def trim_polyline_ends(points: list[T], meters: float = HIDE_START_END_METERS) -> list[T]:
    """Return the middle of the polyline with the first and last `meters` of
    travel removed. Objects must expose `.lat` and `.lng`. Never returns the
    raw first/last point of a real route: if the route is too short to trim
    both ends, collapse to a single interior point (privacy beats fidelity)."""
    if len(points) <= 2:
        return [points[len(points) // 2]] if points else []

    # Walk from the start until cumulative distance exceeds `meters`.
    start = len(points)
    acc = 0.0
    for i in range(1, len(points)):
        acc += _dist(points[i - 1], points[i])
        if acc >= meters:
            start = i
            break

    # Walk from the end similarly.
    end = -1
    acc = 0.0
    for i in range(len(points) - 1, 0, -1):
        acc += _dist(points[i], points[i - 1])
        if acc >= meters:
            end = i - 1
            break

    if start > end:
        # Ends overlap — route too short to keep a safe middle. Return one
        # interior point so the front door is never the first/last coordinate.
        return [points[len(points) // 2]]
    return points[start : end + 1]
