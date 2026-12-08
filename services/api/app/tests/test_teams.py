from __future__ import annotations

import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import User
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
    return body["access_token"], {"Authorization": f"Bearer {body['access_token']}"}


def test_set_team_color_first_time_succeeds():
    _, h = _auth()
    response = client.patch("/auth/me", json={"team_color": "orange"}, headers=h)
    assert response.status_code == 200
    me = client.get("/auth/me", headers=h).json()
    assert me["team_color"] == "orange"
    assert me["team_color_changed_at"] is not None


def test_set_team_color_invalid_rejected():
    _, h = _auth()
    response = client.patch("/auth/me", json={"team_color": "pink"}, headers=h)
    assert response.status_code == 400
    assert response.json()["detail"] == "invalid_team_color"


def test_set_team_color_same_value_is_no_op():
    _, h = _auth()
    client.patch("/auth/me", json={"team_color": "teal"}, headers=h)
    # Patching the same colour again must not throw cooldown.
    response = client.patch("/auth/me", json={"team_color": "teal"}, headers=h)
    assert response.status_code == 200


def test_change_team_color_within_cooldown_rejected():
    _, h = _auth()
    client.patch("/auth/me", json={"team_color": "orange"}, headers=h)
    response = client.patch("/auth/me", json={"team_color": "teal"}, headers=h)
    assert response.status_code == 429
    detail = response.json()["detail"]
    assert detail["error"] == "team_color_cooldown"
    assert detail["seconds_remaining"] > 0


def test_change_team_color_after_cooldown_succeeds():
    _, h = _auth()
    client.patch("/auth/me", json={"team_color": "orange"}, headers=h)
    # Backdate the change-timestamp to 8 days ago to simulate cooldown elapsing.
    with SessionLocal() as db:
        user = db.query(User).filter(User.username == "alice").first()
        user.team_color_changed_at = datetime.now(timezone.utc) - timedelta(days=8)
        db.commit()
    response = client.patch("/auth/me", json={"team_color": "teal"}, headers=h)
    assert response.status_code == 200
    assert client.get("/auth/me", headers=h).json()["team_color"] == "teal"


def test_team_leaderboard_returns_all_four_colours_when_empty():
    _, h = _auth()
    response = client.get("/teams/leaderboard?period=week", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert len(body["entries"]) == 4
    assert {e["team_color"] for e in body["entries"]} == {"orange", "teal", "violet", "yellow"}
    assert body["me_color"] is None


def test_team_leaderboard_includes_me_after_activity():
    _, h = _auth()
    client.patch("/auth/me", json={"team_color": "violet"}, headers=h)
    payload = _activity()
    analyze = client.post("/activities/analyze", json=payload, headers=h)
    assert analyze.status_code == 200
    response = client.get("/teams/leaderboard?period=week", headers=h)
    body = response.json()
    assert body["me_color"] == "violet"
    assert body["me"] is not None
    assert body["me"]["activities"] >= 1


def test_team_leaderboard_period_validation():
    _, h = _auth()
    response = client.get("/teams/leaderboard?period=invalid", headers=h)
    assert response.status_code == 422


def _activity() -> dict:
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
