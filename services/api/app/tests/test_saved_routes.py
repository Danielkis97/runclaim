from __future__ import annotations

import os
import uuid

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import SavedRoute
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


def _auth() -> dict:
    body = client.post(
        "/auth/register",
        json={"email": "alice@example.com", "username": "alice", "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


def _polyline() -> list[dict]:
    return [
        {"lat": 52.5200, "lng": 13.4050},
        {"lat": 52.5245, "lng": 13.4050},
        {"lat": 52.5245, "lng": 13.4115},
        {"lat": 52.5200, "lng": 13.4115},
        {"lat": 52.5200, "lng": 13.4050},
    ]


def test_create_saved_route():
    h = _auth()
    response = client.post(
        "/saved-routes",
        json={"name": "Mitte loop", "polyline": _polyline(), "distance_m": 800},
        headers=h,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Mitte loop"
    with SessionLocal() as db:
        assert db.query(SavedRoute).count() == 1


def test_list_saved_routes_latest_first():
    h = _auth()
    client.post("/saved-routes", json={"name": "first", "polyline": _polyline()}, headers=h)
    client.post("/saved-routes", json={"name": "second", "polyline": _polyline()}, headers=h)
    body = client.get("/saved-routes", headers=h).json()
    assert [r["name"] for r in body["items"]] == ["second", "first"]


def test_get_saved_route_returns_polyline():
    h = _auth()
    created = client.post(
        "/saved-routes",
        json={"name": "Mitte loop", "polyline": _polyline()},
        headers=h,
    ).json()
    body = client.get(f"/saved-routes/{created['id']}", headers=h).json()
    assert len(body["polyline"]) == 5
    assert body["polyline"][0]["lat"] == 52.5200


def test_delete_saved_route():
    h = _auth()
    created = client.post(
        "/saved-routes",
        json={"name": "Mitte loop", "polyline": _polyline()},
        headers=h,
    ).json()
    response = client.delete(f"/saved-routes/{created['id']}", headers=h)
    assert response.status_code == 204
    with SessionLocal() as db:
        assert db.query(SavedRoute).count() == 0


def test_other_user_cant_read_route():
    h_a = _auth()
    created = client.post(
        "/saved-routes",
        json={"name": "Mitte loop", "polyline": _polyline()},
        headers=h_a,
    ).json()
    body_b = client.post(
        "/auth/register",
        json={"email": "b@example.com", "username": "bob", "password": "password123", "age_confirmed": True},
    ).json()
    h_b = {"Authorization": f"Bearer {body_b['access_token']}"}
    response = client.get(f"/saved-routes/{created['id']}", headers=h_b)
    assert response.status_code == 404


def test_save_from_activity_copies_gps_points():
    h = _auth()
    activity_id = str(uuid.uuid4())
    activity_payload = {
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
    client.post("/activities/analyze", json=activity_payload, headers=h)
    response = client.post(
        "/saved-routes/from-activity",
        json={"activity_id": activity_id, "name": "Sonntag-Loop"},
        headers=h,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Sonntag-Loop"
    assert body["source_activity_id"] is not None


def test_save_from_unknown_activity_404():
    h = _auth()
    response = client.post(
        "/saved-routes/from-activity",
        json={"activity_id": "does-not-exist", "name": "x"},
        headers=h,
    )
    assert response.status_code == 404
