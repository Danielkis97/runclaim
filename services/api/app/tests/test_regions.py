from __future__ import annotations

import os
import uuid

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.session import engine
from app.main import app
from app.services.regions import detect_region, region_name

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


# Service-level tests ----------------------------------------------------


def test_detect_region_berlin():
    assert detect_region(52.52, 13.405) == "DE-BE"


def test_detect_region_munich():
    assert detect_region(48.137, 11.575) == "DE-BY"


def test_detect_region_hamburg():
    assert detect_region(53.55, 9.99) == "DE-HH"


def test_detect_region_outside_germany_returns_country_or_none():
    # Vienna -> Austria
    assert detect_region(48.21, 16.37) == "AT"
    # Zurich -> Switzerland
    assert detect_region(47.38, 8.55) == "CH"


def test_detect_region_far_outside_returns_none():
    # Middle of the Atlantic
    assert detect_region(30.0, -40.0) is None


def test_region_name_known():
    assert region_name("DE-BE") == "Berlin"
    assert region_name("AT") == "Österreich"


def test_region_name_unknown_falls_back_to_code():
    assert region_name("ZZ-XX") == "ZZ-XX"


# Endpoint-level tests ---------------------------------------------------


def test_leaderboard_empty_when_no_activities():
    h = _auth()
    response = client.get("/regions/leaderboard?period=week", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert body["entries"] == []
    assert body["me"] is None


def test_leaderboard_includes_region_after_activity():
    h = _auth()
    payload = _activity_in_berlin()
    analyze = client.post("/activities/analyze", json=payload, headers=h)
    assert analyze.status_code == 200
    response = client.get("/regions/leaderboard?period=week", headers=h)
    assert response.status_code == 200
    entries = response.json()["entries"]
    assert any(e["region_code"] == "DE-BE" for e in entries)


def test_leaderboard_invalid_period_rejected():
    h = _auth()
    response = client.get("/regions/leaderboard?period=eternity", headers=h)
    assert response.status_code == 422


def test_leaderboard_me_set_from_profile_region():
    h = _auth()
    client.patch("/auth/me", json={"region_code": "DE-BY"}, headers=h)
    response = client.get("/regions/leaderboard?period=week", headers=h)
    body = response.json()
    assert body["me_region"] == "DE-BY"


def test_me_includes_region_code_after_patch():
    h = _auth()
    response = client.patch("/auth/me", json={"region_code": "DE-NW"}, headers=h)
    assert response.status_code == 200
    me = client.get("/auth/me", headers=h).json()
    assert me["region_code"] == "DE-NW"


def _activity_in_berlin() -> dict:
    return {
        "id": str(uuid.uuid4()),
        "type": "run",
        "started_at": "2026-05-25T12:00:00Z",
        "ended_at": "2026-05-25T12:10:00Z",
        "duration_seconds": 600,
        "distance_m": 800.0,
        "avg_speed_kmh": 8.0,
        "max_speed_kmh": 10.0,
        "avg_pace_sec_km": 450,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-25T12:00:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5210, "lng": 13.4060, "timestamp": "2026-05-25T12:02:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 45, "provider": "fused"},
            {"lat": 52.5215, "lng": 13.4055, "timestamp": "2026-05-25T12:05:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 90, "provider": "fused"},
            {"lat": 52.5205, "lng": 13.4045, "timestamp": "2026-05-25T12:07:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 180, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-25T12:10:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 270, "provider": "fused"},
        ],
    }
