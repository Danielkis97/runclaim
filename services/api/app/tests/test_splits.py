from __future__ import annotations

import os
import uuid

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.session import engine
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


def _record_long_run() -> tuple[str, dict]:
    """Build an ~3 km loop run with timestamps so splits emit cleanly."""
    h = _auth()
    activity_id = str(uuid.uuid4())
    # 0.01 degree latitude ~ 1.11 km. Walk a ~3 km zigzag with 6 sampled
    # points spaced 10 minutes apart for an 18-minute total — should yield
    # at least one full split.
    points = [
        {"lat": 52.5000, "lng": 13.4050, "timestamp": "2026-05-26T10:00:00Z", "accuracy_m": 5, "speed_mps": 2.5, "provider": "fused"},
        {"lat": 52.5100, "lng": 13.4050, "timestamp": "2026-05-26T10:03:00Z", "accuracy_m": 5, "speed_mps": 2.5, "provider": "fused"},
        {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T10:06:30Z", "accuracy_m": 5, "speed_mps": 2.5, "provider": "fused"},
        {"lat": 52.5300, "lng": 13.4050, "timestamp": "2026-05-26T10:10:00Z", "accuracy_m": 5, "speed_mps": 2.5, "provider": "fused"},
        {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T10:14:00Z", "accuracy_m": 5, "speed_mps": 2.5, "provider": "fused"},
        {"lat": 52.5000, "lng": 13.4050, "timestamp": "2026-05-26T10:20:00Z", "accuracy_m": 5, "speed_mps": 2.5, "provider": "fused"},
    ]
    payload = {
        "id": activity_id,
        "type": "run",
        "started_at": "2026-05-26T10:00:00Z",
        "ended_at": "2026-05-26T10:20:00Z",
        "duration_seconds": 1200,
        "distance_m": 3000.0,
        "avg_speed_kmh": 9.0,
        "max_speed_kmh": 10.0,
        "avg_pace_sec_km": 400,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": points,
    }
    client.post("/activities/analyze", json=payload, headers=h)
    return activity_id, h


def test_splits_returned():
    activity_id, h = _record_long_run()
    response = client.get(f"/activities/{activity_id}/splits", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert len(body["splits"]) >= 2
    # Every split has the required fields.
    s = body["splits"][0]
    assert {"index", "distance_m", "duration_s", "avg_pace_sec_km", "pace_zone"} <= set(s.keys())
    assert 1 <= s["pace_zone"] <= 5


def test_splits_unknown_activity_404():
    h = _auth()
    response = client.get("/activities/does-not-exist/splits", headers=h)
    assert response.status_code == 404


def test_splits_other_user_404():
    activity_id, h_a = _record_long_run()
    h_b = _auth("b@example.com", "bob")
    response = client.get(f"/activities/{activity_id}/splits", headers=h_b)
    assert response.status_code == 404


def test_splits_fastest_index_present():
    activity_id, h = _record_long_run()
    body = client.get(f"/activities/{activity_id}/splits", headers=h).json()
    # With multiple full splits, fastest_index should resolve to a real index.
    if any(not s["partial"] for s in body["splits"]):
        assert body["fastest_index"] is not None
