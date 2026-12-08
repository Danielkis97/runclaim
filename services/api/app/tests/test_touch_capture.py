from __future__ import annotations

import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import CaptureEventModel, ZoneCellModel
from app.db.session import SessionLocal, engine
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _auth(email: str = "alice@example.com", username: str = "alice") -> dict:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


def test_touch_capture_pipeline_yields_cells_for_walk_through():
    """A linear walk crossing several H3 cells should claim them via the
    path-length rule (no closed loop required)."""
    h = _auth()
    payload = _linear_walk()
    response = client.post("/activities/analyze", json=payload, headers=h)
    assert response.status_code == 200
    body = response.json()
    # walk_capture passes through ~5 H3 res-9 cells over the chosen leg.
    assert body["analysis_status"] == "valid_capture"
    assert body["capture"]["captured_cells"] >= 1
    with SessionLocal() as db:
        events = db.query(CaptureEventModel).all()
        assert all(e.capture_mode == "touch" for e in events)


def test_touch_refresh_cooldown_blocks_back_and_forth():
    """Re-walking your own touch-captured cell inside the 6h window must
    block instead of refresh, so back-and-forth grinding can't extend
    the hold timer indefinitely."""
    h = _auth()
    client.post("/activities/analyze", json=_linear_walk(seed="A"), headers=h)
    # Second walk along the same path — without the cooldown this would
    # refresh every cell. With the cooldown nothing crosses the line.
    second = client.post("/activities/analyze", json=_linear_walk(seed="B"), headers=h).json()
    assert second["capture"]["captured_cells"] == 0
    assert second["capture"]["protected_cells_blocked"] >= 1


def test_touch_refresh_after_cooldown_succeeds():
    h = _auth()
    client.post("/activities/analyze", json=_linear_walk(seed="A"), headers=h)
    # Backdate every cell to 8 hours ago so the cooldown is past.
    with SessionLocal() as db:
        for cell in db.query(ZoneCellModel).all():
            cell.captured_at = datetime.now(timezone.utc) - timedelta(hours=8)
        db.commit()
    second = client.post("/activities/analyze", json=_linear_walk(seed="B"), headers=h).json()
    assert second["capture"]["refreshed_cells"] >= 1


def test_sub_four_point_walk_capture_claims_nothing():
    """[pipeline-hunt] A walk_capture with < 4 GPS points is flagged 'error' and
    earns no leaderboard points, so it must NOT mutate territory. Before the fix
    touch-capture still claimed cells + wrote CaptureEvents that the points
    pipeline then skipped (status=='error' bypasses point creation), leaving
    cells 'captured' but worth nothing. Loop mode was already guarded; this
    closes the touch path."""
    h = _auth()
    payload = {
        "id": f"short-{uuid.uuid4()}",
        "type": "walk_capture",
        "started_at": "2026-05-26T13:00:00Z",
        "ended_at": "2026-05-26T13:09:00Z",
        "duration_seconds": 540,
        "distance_m": 700.0,
        "avg_speed_kmh": 3.6,
        "max_speed_kmh": 4.5,
        "avg_pace_sec_km": 1000,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        # Only 3 points (< 4), but spanning ~660 m so touch detection WOULD
        # otherwise find cells to claim.
        "points": [
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T13:00:00Z", "accuracy_m": 4, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
            {"lat": 52.5230, "lng": 13.4050, "timestamp": "2026-05-26T13:04:30Z", "accuracy_m": 4, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
            {"lat": 52.5260, "lng": 13.4050, "timestamp": "2026-05-26T13:09:00Z", "accuracy_m": 4, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
        ],
    }
    body = client.post("/activities/analyze", json=payload, headers=h).json()
    assert body["analysis_status"] == "error"
    assert body.get("capture", {}).get("captured_cells", 0) == 0
    # The invariant: no territory was mutated for an invalid run.
    with SessionLocal() as db:
        assert db.query(CaptureEventModel).count() == 0
        assert db.query(ZoneCellModel).filter(ZoneCellModel.owner_user_id.isnot(None)).count() == 0


def test_loop_capture_still_uses_loop_mode():
    """Regression: regular run / loop should still emit capture_mode='loop'."""
    h = _auth()
    payload = _loop_run()
    client.post("/activities/analyze", json=payload, headers=h)
    with SessionLocal() as db:
        events = db.query(CaptureEventModel).all()
        assert events  # something was captured
        assert all(e.capture_mode == "loop" for e in events)


def test_touch_capture_points_are_halved_vs_loop():
    """Cells captured in touch mode should pay roughly half the points of an
    equivalent loop capture (the 0.5x multiplier in scoring)."""
    h_loop = _auth("loop@example.com", "looper")
    client.post("/activities/analyze", json=_loop_run(), headers=h_loop)
    h_touch = _auth("touch@example.com", "toucher")
    # Use a touch payload that captures a similar number of cells.
    client.post("/activities/analyze", json=_linear_walk(), headers=h_touch)
    with SessionLocal() as db:
        loop_events = db.query(CaptureEventModel).filter(CaptureEventModel.capture_mode == "loop").all()
        touch_events = db.query(CaptureEventModel).filter(CaptureEventModel.capture_mode == "touch").all()
        if not loop_events or not touch_events:
            pytest.skip("payloads did not produce both event kinds")
        loop_avg = sum(e.points_awarded for e in loop_events) / len(loop_events)
        touch_avg = sum(e.points_awarded for e in touch_events) / len(touch_events)
        # Touch must pay roughly HALF — crucially it must be > 0. The old
        # assertion (touch_avg <= loop_avg) trivially passed when touch silently
        # paid 0, masking the discriminator bug. Pin it to (0, ~0.6*loop].
        assert touch_avg > 0
        assert touch_avg <= loop_avg * 0.6


def _loop_run() -> dict:
    return {
        "id": str(uuid.uuid4()),
        "type": "run",
        "started_at": "2026-05-26T12:00:00Z",
        "ended_at": "2026-05-26T12:10:00Z",
        "duration_seconds": 600,
        "distance_m": 1200.0,
        "avg_speed_kmh": 8.0,
        "max_speed_kmh": 10.0,
        "avg_pace_sec_km": 450,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T12:00:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4050, "timestamp": "2026-05-26T12:02:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4115, "timestamp": "2026-05-26T12:05:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 90, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4115, "timestamp": "2026-05-26T12:07:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 180, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T12:10:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 270, "provider": "fused"},
        ],
    }


def _linear_walk(seed: str = "A") -> dict:
    """Open linear walk from A → B over ~800 m. Slow enough that each
    GPS sample inside a cell adds >50 m of path, triggering touch capture.

    The seed is just to keep activity ids unique across calls within a test."""
    return {
        "id": f"{seed}-{uuid.uuid4()}",
        "type": "walk_capture",
        "started_at": "2026-05-26T13:00:00Z",
        "ended_at": "2026-05-26T13:15:00Z",
        "duration_seconds": 900,
        "distance_m": 900.0,
        "avg_speed_kmh": 3.6,
        "max_speed_kmh": 4.5,
        "avg_pace_sec_km": 1000,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T13:00:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
            {"lat": 52.5215, "lng": 13.4050, "timestamp": "2026-05-26T13:03:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
            {"lat": 52.5230, "lng": 13.4050, "timestamp": "2026-05-26T13:06:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4050, "timestamp": "2026-05-26T13:09:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
            {"lat": 52.5260, "lng": 13.4050, "timestamp": "2026-05-26T13:12:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
            {"lat": 52.5275, "lng": 13.4050, "timestamp": "2026-05-26T13:15:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
        ],
    }


# Direct unit tests for the dwell gate ([#18b]) -------------------------------

def _gp(lat: float, lng: float, t_offset_s: int):
    from app.core.types import GpsPoint
    base = datetime(2026, 5, 26, 13, 0, 0, tzinfo=timezone.utc)
    return GpsPoint(lat=lat, lng=lng, timestamp=base + timedelta(seconds=t_offset_s))


def _route(points: list) -> "object":
    from app.core.types import CleanedRoute
    return CleanedRoute(
        points=points,
        removed_outliers=0,
        distance_m=0.0,
        duration_seconds=0,
        moving_duration_seconds=0,
        avg_speed_kmh=0.0,
        max_speed_kmh=0.0,
        pause_ratio=0.0,
        gps_quality_score=1.0,
    )


def test_dwell_rule_ignores_a_moving_sparse_segment():
    """[#18b] Two points ~30 m and 35 s apart is movement at ~0.86 m/s, not
    lingering. The dwell rule must NOT auto-qualify the start cell. (~30 m of
    path is also under the 50 m path threshold, so nothing should be captured.)"""
    from app.services.touch_capture import detect_touch_cells

    # ~30 m north over 35 s.
    pts = [_gp(52.5200, 13.4050, 0), _gp(52.5200 + 30 / 111_320.0, 13.4050, 35)]
    assert detect_touch_cells(_route(pts)) == set()


def test_dwell_rule_still_credits_a_stationary_stop():
    """[#18b] A genuine stop — ~2 m over 35 s (~0.06 m/s) — is real lingering and
    must still qualify the cell via the dwell rule."""
    from app.services.touch_capture import detect_touch_cells

    pts = [_gp(52.5200, 13.4050, 0), _gp(52.5200 + 2 / 111_320.0, 13.4050, 35)]
    captured = detect_touch_cells(_route(pts))
    assert len(captured) == 1


def test_path_rule_still_credits_a_moving_segment_over_threshold():
    """[#18b] Gating dwell on stationarity must not break the path rule: a moving
    segment covering >= 50 m still qualifies its start cell via path length."""
    from app.services.touch_capture import detect_touch_cells

    # ~60 m north over 35 s — clearly moving, but over the 50 m path gate.
    pts = [_gp(52.5200, 13.4050, 0), _gp(52.5200 + 60 / 111_320.0, 13.4050, 35)]
    captured = detect_touch_cells(_route(pts))
    assert len(captured) == 1
