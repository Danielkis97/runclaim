from __future__ import annotations

import os
import uuid

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import ActivityTag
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


def _activity(activity_id: str) -> dict:
    return {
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


def test_add_tag_to_own_activity():
    h = _auth()
    activity_id = str(uuid.uuid4())
    client.post("/activities/analyze", json=_activity(activity_id), headers=h)
    response = client.post(f"/activities/{activity_id}/tags", json={"name": "Tempo"}, headers=h)
    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Tempo"
    assert body["already_tagged"] is False


def test_duplicate_tag_is_idempotent():
    h = _auth()
    activity_id = str(uuid.uuid4())
    client.post("/activities/analyze", json=_activity(activity_id), headers=h)
    first = client.post(f"/activities/{activity_id}/tags", json={"name": "Tempo"}, headers=h).json()
    second = client.post(f"/activities/{activity_id}/tags", json={"name": "tempo"}, headers=h).json()
    assert second["id"] == first["id"]
    assert second["already_tagged"] is True


def test_tag_with_underscore_is_not_wildcard_deduped():
    # A literal "_" / "%" in a tag must not be treated as a SQL LIKE wildcard:
    # adding "a_c" to an activity that already has "abc" is a DISTINCT tag.
    h = _auth()
    activity_id = str(uuid.uuid4())
    client.post("/activities/analyze", json=_activity(activity_id), headers=h)
    client.post(f"/activities/{activity_id}/tags", json={"name": "abc"}, headers=h)
    second = client.post(f"/activities/{activity_id}/tags", json={"name": "a_c"}, headers=h).json()
    assert second["already_tagged"] is False
    names = {t["name"] for t in client.get(f"/activities/{activity_id}/tags", headers=h).json()["items"]}
    assert names == {"abc", "a_c"}


def test_list_tags_returns_chronological():
    h = _auth()
    activity_id = str(uuid.uuid4())
    client.post("/activities/analyze", json=_activity(activity_id), headers=h)
    client.post(f"/activities/{activity_id}/tags", json={"name": "Tempo"}, headers=h)
    client.post(f"/activities/{activity_id}/tags", json={"name": "Marathon-prep"}, headers=h)
    body = client.get(f"/activities/{activity_id}/tags", headers=h).json()
    names = [t["name"] for t in body["items"]]
    assert names == ["Tempo", "Marathon-prep"]


def test_remove_tag():
    h = _auth()
    activity_id = str(uuid.uuid4())
    client.post("/activities/analyze", json=_activity(activity_id), headers=h)
    tag = client.post(f"/activities/{activity_id}/tags", json={"name": "Tempo"}, headers=h).json()
    response = client.delete(f"/activities/{activity_id}/tags/{tag['id']}", headers=h)
    assert response.status_code == 204
    body = client.get(f"/activities/{activity_id}/tags", headers=h).json()
    assert body["items"] == []


def test_other_user_cant_tag():
    h_a = _auth()
    activity_id = str(uuid.uuid4())
    client.post("/activities/analyze", json=_activity(activity_id), headers=h_a)
    body_b = client.post(
        "/auth/register",
        json={"email": "b@example.com", "username": "bob", "password": "password123", "age_confirmed": True},
    ).json()
    h_b = {"Authorization": f"Bearer {body_b['access_token']}"}
    response = client.post(f"/activities/{activity_id}/tags", json={"name": "Sneaky"}, headers=h_b)
    assert response.status_code == 404


def test_tag_dictionary_sorted_by_usage():
    h = _auth()
    a_id = str(uuid.uuid4())
    b_id = str(uuid.uuid4())
    client.post("/activities/analyze", json=_activity(a_id), headers=h)
    client.post("/activities/analyze", json=_activity(b_id), headers=h)
    client.post(f"/activities/{a_id}/tags", json={"name": "Tempo"}, headers=h)
    client.post(f"/activities/{b_id}/tags", json={"name": "Tempo"}, headers=h)
    client.post(f"/activities/{a_id}/tags", json={"name": "Sprint"}, headers=h)
    body = client.get("/activities/tags/dictionary", headers=h).json()
    assert body["items"][0]["name"] == "Tempo"
    assert body["items"][0]["usage_count"] == 2
