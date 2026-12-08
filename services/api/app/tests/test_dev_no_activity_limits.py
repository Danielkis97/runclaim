"""Smoke tests for the DEV_NO_ACTIVITY_LIMITS bypass.

The flag is env-only. We toggle it inside each test and rely on
pipeline.analyze_route reading the env via dev_no_activity_limits() at
call time (not at import time).
"""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest

from app.core.types import ActivityType, GpsPoint
from app.services.pipeline import analyze_route


def _short_loop() -> list[GpsPoint]:
    """1-minute jog around a ~120 m × 120 m square — well under the 5-min
    minimum and well below the 10 000 m² area floor."""
    base = datetime(2026, 5, 26, 10, 0, tzinfo=timezone.utc)
    coords = [
        (52.5200, 13.4050),
        (52.5211, 13.4050),
        (52.5211, 13.4068),
        (52.5200, 13.4068),
        (52.5200, 13.4050),
    ]
    # ~60 seconds spread across 5 points = 15 s per leg.
    out: list[GpsPoint] = []
    for i, (lat, lng) in enumerate(coords):
        out.append(GpsPoint(
            lat=lat,
            lng=lng,
            timestamp=base + timedelta(seconds=i * 15),
            accuracy_m=5,
            speed_mps=3.0,
        ))
    return out


@pytest.fixture(autouse=True)
def clear_env():
    os.environ.pop("DEV_NO_ACTIVITY_LIMITS", None)
    yield
    os.environ.pop("DEV_NO_ACTIVITY_LIMITS", None)


def test_short_loop_not_eligible_by_default():
    result = analyze_route(_short_loop(), ActivityType.JOG)
    assert result["is_capture_eligible"] is False


def test_short_loop_eligible_with_dev_flag():
    os.environ["DEV_NO_ACTIVITY_LIMITS"] = "1"
    result = analyze_route(_short_loop(), ActivityType.JOG)
    assert result["is_capture_eligible"] is True
    # Cells should now be returned because eligible==True triggers the H3 fill.
    assert len(result["h3_cells"]) > 0


def test_flag_off_string_treated_as_off():
    os.environ["DEV_NO_ACTIVITY_LIMITS"] = "0"
    result = analyze_route(_short_loop(), ActivityType.JOG)
    assert result["is_capture_eligible"] is False


def test_flag_accepts_true_yes_aliases():
    for value in ("true", "yes", "TRUE", "Yes"):
        os.environ["DEV_NO_ACTIVITY_LIMITS"] = value
        result = analyze_route(_short_loop(), ActivityType.JOG)
        assert result["is_capture_eligible"] is True, f"flag {value!r} should enable"
