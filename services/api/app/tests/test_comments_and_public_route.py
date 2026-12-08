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


def _auth(email: str, username: str) -> tuple[str, dict]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _create_activity(headers: dict) -> str:
    activity_id = str(uuid.uuid4())
    client.post("/activities/analyze", json=_activity(activity_id), headers=headers)
    return activity_id


# Public route ---------------------------------------------------------------


def test_public_route_requires_public_route_flag():
    user_b_id, h_b = _auth("b@example.com", "bob")
    activity_id = _create_activity(h_b)
    # Bob has privacy default publicRoute=false (initial), so even self-requesting...
    _, h_a = _auth("a@example.com", "alice")
    response = client.get(f"/activities/public/{user_b_id}/{activity_id}", headers=h_a)
    assert response.status_code == 404


def test_public_route_works_when_owner_opts_in():
    user_b_id, h_b = _auth("b@example.com", "bob")
    client.patch(
        "/auth/me",
        json={"privacy_defaults": {"hideStartEnd": False, "publicRoute": True, "territoryPublicAnonymized": True}},
        headers=h_b,
    )
    activity_id = _create_activity(h_b)
    _, h_a = _auth("a@example.com", "alice")
    response = client.get(f"/activities/public/{user_b_id}/{activity_id}", headers=h_a)
    assert response.status_code == 200
    body = response.json()
    assert body["owner_username"] == "bob"
    assert body["distance_m"] > 0
    assert len(body["points"]) >= 4


def test_public_route_unknown_owner_404():
    _, h_a = _auth("a@example.com", "alice")
    response = client.get("/activities/public/unknown-user/some-activity", headers=h_a)
    assert response.status_code == 404


def _activity(activity_id: str) -> dict:
    return {
        "id": activity_id,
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
            {"lat": 52.5245, "lng": 13.4050, "timestamp": "2026-05-25T12:02:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4115, "timestamp": "2026-05-25T12:05:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 90, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4115, "timestamp": "2026-05-25T12:07:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 180, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-25T12:10:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 270, "provider": "fused"},
        ],
    }
