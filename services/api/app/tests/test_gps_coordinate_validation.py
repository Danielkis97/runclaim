from __future__ import annotations

import math

import pytest
from pydantic import ValidationError

from app.schemas.activity import MobileGpsPoint


def _pt(lat, lng):
    return MobileGpsPoint(lat=lat, lng=lng, timestamp="2026-01-01T00:00:00Z")


def test_valid_coordinate_accepted():
    p = _pt(52.5, 13.4)
    assert p.lat == 52.5 and p.lng == 13.4


@pytest.mark.parametrize("lat,lng", [
    (math.nan, 13.4),   # NaN crashed h3 / shapely with an unhandled 500
    (52.5, math.inf),
    (-math.inf, 13.4),
    (95.0, 13.4),       # out of range; h3 would wrap to an unvisited cell
    (52.5, 200.0),      # longitude 200 wraps to -160
    (52.5, -181.0),
])
def test_bad_coordinate_rejected(lat, lng):
    with pytest.raises(ValidationError):
        _pt(lat, lng)
