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


def _auth() -> dict:
    body = client.post(
        "/auth/register",
        json={"email": "alice@example.com", "username": "alice", "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


def _record(headers: dict, *, started_at: str) -> str:
    activity_id = str(uuid.uuid4())
    payload = {
        "id": activity_id,
        "type": "run",
        "started_at": started_at,
        "ended_at": started_at,
        "duration_seconds": 600,
        "distance_m": 1000.0,
        "avg_speed_kmh": 6.0,
        "max_speed_kmh": 8.0,
        "avg_pace_sec_km": 600,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.52, "lng": 13.40, "timestamp": started_at, "accuracy_m": 5, "speed_mps": 2, "provider": "fused"},
            {"lat": 52.521, "lng": 13.40, "timestamp": started_at, "accuracy_m": 5, "speed_mps": 2, "provider": "fused"},
            {"lat": 52.521, "lng": 13.401, "timestamp": started_at, "accuracy_m": 5, "speed_mps": 2, "provider": "fused"},
            {"lat": 52.52, "lng": 13.401, "timestamp": started_at, "accuracy_m": 5, "speed_mps": 2, "provider": "fused"},
        ],
    }
    client.post("/activities/analyze", json=payload, headers=headers)
    return activity_id


def test_lifetime_empty_user():
    h = _auth()
    body = client.get("/fitness/me/lifetime", headers=h).json()
    assert body["total_activities"] == 0
    assert body["years"] == []
    assert body["best"]["fastest_pace_sec_km"] is None


def test_lifetime_groups_by_year():
    h = _auth()
    _record(h, started_at="2024-06-01T10:00:00Z")
    _record(h, started_at="2024-12-01T10:00:00Z")
    _record(h, started_at="2025-01-15T10:00:00Z")
    _record(h, started_at="2026-05-26T10:00:00Z")
    body = client.get("/fitness/me/lifetime", headers=h).json()
    assert body["total_activities"] == 4
    years = {y["year"]: y for y in body["years"]}
    assert years[2024]["activities"] == 2
    assert years[2025]["activities"] == 1
    assert years[2026]["activities"] == 1
    # Years sorted ascending.
    assert [y["year"] for y in body["years"]] == [2024, 2025, 2026]


def test_lifetime_best_picks_most_active_year():
    h = _auth()
    for _ in range(3):
        _record(h, started_at="2025-06-01T10:00:00Z")
    _record(h, started_at="2026-05-26T10:00:00Z")
    body = client.get("/fitness/me/lifetime", headers=h).json()
    assert body["best"]["most_active_year"] == 2025
    assert body["best"]["most_active_year_count"] == 3


def test_first_run_at_returned():
    h = _auth()
    _record(h, started_at="2024-06-01T10:00:00Z")
    _record(h, started_at="2025-01-15T10:00:00Z")
    body = client.get("/fitness/me/lifetime", headers=h).json()
    assert body["first_run_at"].startswith("2024-06-01")
