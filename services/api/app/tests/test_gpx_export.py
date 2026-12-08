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


def _activity_payload() -> dict:
    activity_id = str(uuid.uuid4())
    return activity_id, {
        "id": activity_id,
        "type": "run",
        "started_at": "2026-05-26T10:00:00Z",
        "ended_at": "2026-05-26T10:10:00Z",
        "duration_seconds": 600,
        "distance_m": 800.0,
        "avg_speed_kmh": 8.0,
        "max_speed_kmh": 10.0,
        "avg_pace_sec_km": 450,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T10:00:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4050, "timestamp": "2026-05-26T10:02:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4115, "timestamp": "2026-05-26T10:05:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 90, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4115, "timestamp": "2026-05-26T10:07:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 180, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T10:10:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 270, "provider": "fused"},
        ],
    }


def test_gpx_export_returns_well_formed_xml():
    h = _auth()
    activity_id, payload = _activity_payload()
    client.post("/activities/analyze", json=payload, headers=h)
    response = client.get(f"/activities/{activity_id}/gpx", headers=h)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/gpx+xml")
    body = response.text
    assert body.startswith("<?xml")
    assert "<gpx version=\"1.1\"" in body
    assert "<trkseg>" in body
    # 5 GPS points -> 5 <trkpt> tags
    assert body.count("<trkpt") == 5
    assert "lat=\"52.5200000\"" in body  # first point lat preserved


def test_gpx_export_includes_content_disposition():
    h = _auth()
    activity_id, payload = _activity_payload()
    client.post("/activities/analyze", json=payload, headers=h)
    response = client.get(f"/activities/{activity_id}/gpx", headers=h)
    assert "attachment" in response.headers.get("content-disposition", "")
    assert ".gpx" in response.headers.get("content-disposition", "")


def test_gpx_export_unknown_activity_404():
    h = _auth()
    response = client.get("/activities/does-not-exist/gpx", headers=h)
    assert response.status_code == 404


def test_gpx_export_other_user_activity_404():
    h_a = _auth()
    body_b = client.post(
        "/auth/register",
        json={"email": "b@example.com", "username": "bob", "password": "password123", "age_confirmed": True},
    ).json()
    h_b = {"Authorization": f"Bearer {body_b['access_token']}"}
    activity_id, payload = _activity_payload()
    client.post("/activities/analyze", json=payload, headers=h_a)
    response = client.get(f"/activities/{activity_id}/gpx", headers=h_b)
    assert response.status_code == 404
