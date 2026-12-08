"""Touch-capture: claim H3 cells you physically pass through.

For each GPS point we compute its H3 cell. Cells where the user spent
≥ MIN_DWELL_SECONDS continuously, or where their path crossed ≥ MIN_PATH_M
of linear ground inside the cell, get awarded as touch captures.

The dwell rule fires when a walker stops (red light, photo, doorbell) inside
a cell. The path rule fires when a walker just passes through quickly. Either
gate is enough — both gates active prevents drive-by Auto/Bike spoofing the
mode (raw speed gets capped by the anti-cheat scorer separately).
"""

from __future__ import annotations

from datetime import timedelta
from math import asin, cos, radians, sin, sqrt

import h3

from app.core.config import H3_RESOLUTION
from app.core.types import CleanedRoute

MIN_DWELL_SECONDS = 30
MIN_PATH_M = 50.0
EARTH_RADIUS_M = 6_371_000.0

# A segment only counts toward "dwell" (physical lingering) when the user was
# essentially stationary across it. Above this speed the time gap is travel, not
# standing still — otherwise a single coarse-sampled segment (e.g. two points
# 35 s and ~30 m apart, i.e. ~0.86 m/s of clear movement) would auto-qualify the
# start cell via the dwell rule with zero evidence of stopping. The path rule
# still credits the linear ground covered regardless of speed.
STATIONARY_SPEED_MPS = 0.7  # ~2.5 km/h

# Touch captures pay out at half the score of an equivalent loop capture
# so the loop mode stays the more rewarding play.
TOUCH_CAPTURE_SCORE_MULTIPLIER = 0.5


def detect_touch_cells(route: CleanedRoute) -> set[str]:
    """Returns the set of H3 cell ids the user physically touched long enough
    to claim under the dwell-or-path rule."""
    if not route.points:
        return set()

    # Group points by cell, in chronological order. We walk the list once and
    # accumulate the dwell + path length per cell.
    per_cell_dwell: dict[str, float] = {}
    per_cell_path: dict[str, float] = {}

    prev = None
    for point in route.points:
        cell = h3.latlng_to_cell(point.lat, point.lng, H3_RESOLUTION)
        if prev is not None:
            prev_cell, prev_lat, prev_lng, prev_ts = prev
            seg_seconds = max(0.0, (point.timestamp - prev_ts).total_seconds())
            seg_meters = _haversine_m(prev_lat, prev_lng, point.lat, point.lng)
            # Attribute the segment to the cell where it started (close enough
            # for these scoring thresholds; the alternative is splitting at the
            # cell boundary which adds code for no behavioural change).
            #
            # Path is the linear ground covered — always credited.
            per_cell_path[prev_cell] = per_cell_path.get(prev_cell, 0.0) + seg_meters
            # Dwell is credited ONLY when the user was actually stationary across
            # the segment (low speed). A coarse-sampled MOVING segment is travel
            # time, not lingering, so it must not satisfy the dwell gate alone.
            if seg_seconds > 0.0 and (seg_meters / seg_seconds) < STATIONARY_SPEED_MPS:
                per_cell_dwell[prev_cell] = per_cell_dwell.get(prev_cell, 0.0) + seg_seconds
        prev = (cell, point.lat, point.lng, point.timestamp)

    captured: set[str] = set()
    # Iterate every cell that any segment started in (path keys cover them all;
    # dwell keys are a subset). A cell qualifies under either gate.
    for cell in set(per_cell_path) | set(per_cell_dwell):
        dwell = per_cell_dwell.get(cell, 0.0)
        path = per_cell_path.get(cell, 0.0)
        if dwell >= MIN_DWELL_SECONDS or path >= MIN_PATH_M:
            captured.add(cell)
    return captured


def _haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    phi1, phi2 = radians(lat1), radians(lat2)
    dphi = radians(lat2 - lat1)
    dlng = radians(lng2 - lng1)
    a = sin(dphi / 2) ** 2 + cos(phi1) * cos(phi2) * sin(dlng / 2) ** 2
    return 2 * EARTH_RADIUS_M * asin(sqrt(a))
