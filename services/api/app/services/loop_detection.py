from __future__ import annotations

from shapely.geometry import LineString, Polygon
from shapely.ops import polygonize, unary_union
from shapely.validation import make_valid

from app.core.config import LOOP_CLOSURE_RADIUS_M, MIN_AREA_M2, dev_no_activity_limits
from app.core.types import CleanedRoute, DetectedZone
from app.services.geo import geodesic_area_m2, haversine_m, line_distance_m


def detect_best_loop(route: CleanedRoute) -> DetectedZone:
    points = route.points
    if len(points) < 4:
        return _invalid("too_few_points")

    end = points[-1]
    start_idx = None
    for idx, point in enumerate(points[:-3]):
        if haversine_m(point, end) <= LOOP_CLOSURE_RADIUS_M:
            start_idx = idx
            break

    if start_idx is not None:
        ring = [(p.lng, p.lat) for p in points[start_idx:]]
        ring.append(ring[0])
        return _zone_from_ring(ring, route)

    line = LineString([(p.lng, p.lat) for p in points])
    if not line.is_simple:
        polygons = list(polygonize(unary_union(line)))
        if polygons:
            polygon = max(polygons, key=lambda p: p.area)
            return _zone_from_ring(list(polygon.exterior.coords), route)

    return _invalid("open_route")


def _zone_from_ring(ring: list[tuple[float, float]], route: CleanedRoute) -> DetectedZone:
    polygon = make_valid(Polygon(ring))
    if polygon.is_empty or not polygon.is_valid:
        return _invalid("invalid_geometry")
    if not hasattr(polygon, "exterior") and hasattr(polygon, "geoms"):
        candidates = [geom for geom in polygon.geoms if hasattr(geom, "exterior") and not geom.is_empty]
        if not candidates:
            return _invalid("invalid_geometry")
        polygon = max(candidates, key=lambda p: p.area)
    if not hasattr(polygon, "exterior"):
        return _invalid("invalid_geometry")
    coords = list(polygon.exterior.coords)
    area = geodesic_area_m2(coords)
    bypass = dev_no_activity_limits()
    if area < MIN_AREA_M2 and not bypass:
        return _invalid("area_too_small")
    integrity = max(0.0, min(1.0, route.gps_quality_score / 100 - route.removed_outliers * 0.05))
    is_valid = bypass or integrity >= 0.7
    return DetectedZone(
        polygon_lng_lat=coords,
        area_m2=area,
        perimeter_m=line_distance_m(coords),
        claim_integrity=integrity,
        is_valid=is_valid,
        invalid_reason=None if is_valid else "low_claim_integrity",
    )


def _invalid(reason: str) -> DetectedZone:
    return DetectedZone([], 0.0, 0.0, 0.0, False, reason)
