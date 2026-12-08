from __future__ import annotations

import h3


def polygon_to_h3_cells(polygon_lng_lat: list[tuple[float, float]], resolution: int) -> set[str]:
    if not polygon_lng_lat:
        return set()
    lat_lng = [(lat, lng) for lng, lat in polygon_lng_lat]
    if hasattr(h3, "LatLngPoly") and hasattr(h3, "polygon_to_cells"):
        return set(h3.polygon_to_cells(h3.LatLngPoly(lat_lng), resolution))
    geo_json = {"type": "Polygon", "coordinates": [polygon_lng_lat]}
    if hasattr(h3, "geo_to_cells"):
        return set(h3.geo_to_cells(geo_json, resolution))
    return set(h3.polyfill(geo_json, resolution, geo_json_conformant=True))
