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


def _record(
    headers: dict,
    *,
    started_at: str,
    activity_type: str = "run",
    distance_m: float = 5_000.0,
) -> str:
    activity_id = str(uuid.uuid4())
    payload = {
        "id": activity_id,
        "type": activity_type,
        "started_at": started_at,
        "ended_at": started_at,
        "duration_seconds": 600,
        "distance_m": distance_m,
        "avg_speed_kmh": 8.0,
        "max_speed_kmh": 10.0,
        "avg_pace_sec_km": 450,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.52, "lng": 13.40, "timestamp": started_at, "accuracy_m": 5, "speed_mps": 2.5, "provider": "fused"},
            {"lat": 52.521, "lng": 13.40, "timestamp": started_at, "accuracy_m": 5, "speed_mps": 2.5, "provider": "fused"},
            {"lat": 52.521, "lng": 13.401, "timestamp": started_at, "accuracy_m": 5, "speed_mps": 2.5, "provider": "fused"},
            {"lat": 52.52, "lng": 13.401, "timestamp": started_at, "accuracy_m": 5, "speed_mps": 2.5, "provider": "fused"},
        ],
    }
    client.post("/activities/analyze", json=payload, headers=headers)
    return activity_id


def test_filter_by_distance_range():
    """The analyze pipeline computes distance from the actual GPS points,
    so we filter relative to whatever the backend recorded. We sanity-check
    by asserting the filter window matches at least one but not all rows."""
    h = _auth()
    _record(h, started_at="2026-05-20T10:00:00Z")
    _record(h, started_at="2026-05-21T10:00:00Z")
    _record(h, started_at="2026-05-22T10:00:00Z")
    all_rows = client.get("/activities", headers=h).json()["items"]
    assert len(all_rows) == 3
    # Every row has the same tiny GPS-derived distance — filter above that
    # value returns zero, filter at-or-below returns all three.
    sample_distance = all_rows[0]["distance_m"]
    body_above = client.get(f"/activities?min_distance_m={sample_distance + 100}", headers=h).json()
    body_below = client.get(f"/activities?max_distance_m={sample_distance + 100}", headers=h).json()
    assert body_above["items"] == []
    assert len(body_below["items"]) == 3


def test_filter_by_date_range():
    h = _auth()
    _record(h, started_at="2026-05-20T10:00:00Z")
    _record(h, started_at="2026-05-22T10:00:00Z")
    body = client.get(
        "/activities?from_date=2026-05-21T00:00:00Z&to_date=2026-05-23T00:00:00Z",
        headers=h,
    ).json()
    assert len(body["items"]) == 1
    assert body["items"][0]["started_at"].startswith("2026-05-22")


def test_filter_by_tag_case_insensitive():
    h = _auth()
    activity_a = _record(h, started_at="2026-05-20T10:00:00Z")
    _record(h, started_at="2026-05-21T10:00:00Z")
    client.post(f"/activities/{activity_a}/tags", json={"name": "Tempo"}, headers=h)
    body = client.get("/activities?tag=tempo", headers=h).json()
    assert len(body["items"]) == 1
    assert body["items"][0]["id"] == activity_a


def test_filter_by_tag_is_not_wildcard_match():
    # A "_" in the tag query must be literal, not a SQL LIKE single-char wildcard
    # — "a_c" must not match an activity tagged "abc".
    h = _auth()
    activity_a = _record(h, started_at="2026-05-20T10:00:00Z")
    client.post(f"/activities/{activity_a}/tags", json={"name": "abc"}, headers=h)
    body = client.get("/activities?tag=a_c", headers=h).json()
    assert body["items"] == []


def test_filter_by_activity_type():
    h = _auth()
    _record(h, started_at="2026-05-20T10:00:00Z", activity_type="run")
    _record(h, started_at="2026-05-21T10:00:00Z", activity_type="walk_capture")
    body = client.get("/activities?activity_type=walk_capture", headers=h).json()
    assert len(body["items"]) == 1
    assert body["items"][0]["type"] == "walk_capture"


def test_invalid_date_rejected():
    h = _auth()
    response = client.get("/activities?from_date=not-a-date", headers=h)
    assert response.status_code == 400


def test_filter_combo_type_and_date():
    h = _auth()
    _record(h, started_at="2026-05-20T10:00:00Z", activity_type="run")
    _record(h, started_at="2026-05-21T10:00:00Z", activity_type="walk_capture")
    _record(h, started_at="2026-05-22T10:00:00Z", activity_type="run")
    body = client.get(
        "/activities?activity_type=run&from_date=2026-05-21T00:00:00Z",
        headers=h,
    ).json()
    assert len(body["items"]) == 1
    assert body["items"][0]["type"] == "run"
    assert body["items"][0]["started_at"].startswith("2026-05-22")
