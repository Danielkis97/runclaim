from __future__ import annotations

from math import atan2, cos, radians, sin, sqrt

from pyproj import Geod

from app.core.types import GpsPoint

GEOD = Geod(ellps="WGS84")
EARTH_RADIUS_M = 6_371_000


def haversine_m(a: GpsPoint, b: GpsPoint) -> float:
    lat1, lat2 = radians(a.lat), radians(b.lat)
    dlat = radians(b.lat - a.lat)
    dlng = radians(b.lng - a.lng)
    x = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlng / 2) ** 2
    return 2 * EARTH_RADIUS_M * atan2(sqrt(x), sqrt(1 - x))


def line_distance_m(coords: list[tuple[float, float]]) -> float:
    if len(coords) < 2:
        return 0.0
    total = 0.0
    for first, second in zip(coords, coords[1:]):
        total += GEOD.inv(first[0], first[1], second[0], second[1])[2]
    return total


def geodesic_area_m2(coords_lng_lat: list[tuple[float, float]]) -> float:
    if len(coords_lng_lat) < 4:
        return 0.0
    lngs, lats = zip(*coords_lng_lat)
    area, _ = GEOD.polygon_area_perimeter(lngs, lats)
    return abs(area)
