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


def _register(email: str, username: str) -> tuple[str, dict]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _befriend(user_a: tuple[str, dict], user_b: tuple[str, dict], username_b: str) -> None:
    """Send friend request from A → B (by username), accept on B."""
    _, h_a = user_a
    _, h_b = user_b
    body = client.post("/friends/request", json={"username": username_b}, headers=h_a).json()
    client.post(f"/friends/{body['id']}/accept", headers=h_b)


def _record_for(user_h: dict) -> str:
    activity_id = str(uuid.uuid4())
    payload = {
        "id": activity_id,
        "type": "run",
        "started_at": "2026-05-26T10:00:00Z",
        "ended_at": "2026-05-26T10:10:00Z",
        "duration_seconds": 600,
        "distance_m": 1000.0,
        "avg_speed_kmh": 6.0,
        "max_speed_kmh": 8.0,
        "avg_pace_sec_km": 600,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.52, "lng": 13.40, "timestamp": "2026-05-26T10:00:00Z", "accuracy_m": 5, "speed_mps": 2, "provider": "fused"},
            {"lat": 52.521, "lng": 13.40, "timestamp": "2026-05-26T10:02:30Z", "accuracy_m": 5, "speed_mps": 2, "provider": "fused"},
            {"lat": 52.521, "lng": 13.401, "timestamp": "2026-05-26T10:05:00Z", "accuracy_m": 5, "speed_mps": 2, "provider": "fused"},
            {"lat": 52.52, "lng": 13.401, "timestamp": "2026-05-26T10:07:30Z", "accuracy_m": 5, "speed_mps": 2, "provider": "fused"},
        ],
    }
    client.post("/activities/analyze", json=payload, headers=user_h)
    return activity_id


def test_default_reaction_is_clap():
    alice = _register("a@example.com", "alice")
    bob = _register("b@example.com", "bob")
    _befriend(alice, bob, "bob")
    activity_id = _record_for(alice[1])
    response = client.post(f"/activities/{activity_id}/kudos", headers=bob[1])
    assert response.status_code == 201
    assert response.json()["reaction"] == "clap"


def test_custom_reaction_persists():
    alice = _register("a@example.com", "alice")
    bob = _register("b@example.com", "bob")
    _befriend(alice, bob, "bob")
    activity_id = _record_for(alice[1])
    response = client.post(f"/activities/{activity_id}/kudos", json={"reaction": "fire"}, headers=bob[1])
    assert response.status_code == 201
    assert response.json()["reaction"] == "fire"


def test_changing_reaction_updates_row():
    alice = _register("a@example.com", "alice")
    bob = _register("b@example.com", "bob")
    _befriend(alice, bob, "bob")
    activity_id = _record_for(alice[1])
    first = client.post(f"/activities/{activity_id}/kudos", json={"reaction": "clap"}, headers=bob[1]).json()
    second = client.post(f"/activities/{activity_id}/kudos", json={"reaction": "fire"}, headers=bob[1]).json()
    assert first["id"] == second["id"]
    assert second["reaction"] == "fire"
    assert second.get("updated") is True


def test_invalid_reaction_rejected():
    alice = _register("a@example.com", "alice")
    bob = _register("b@example.com", "bob")
    _befriend(alice, bob, "bob")
    activity_id = _record_for(alice[1])
    response = client.post(f"/activities/{activity_id}/kudos", json={"reaction": "lol"}, headers=bob[1])
    assert response.status_code == 400


def test_feed_includes_reaction_breakdown():
    alice = _register("a@example.com", "alice")
    bob = _register("b@example.com", "bob")
    carol = _register("c@example.com", "carol")
    _befriend(alice, bob, "bob")
    _befriend(alice, carol, "carol")
    _befriend(bob, carol, "carol")
    activity_id = _record_for(alice[1])
    client.post(f"/activities/{activity_id}/kudos", json={"reaction": "fire"}, headers=bob[1])
    client.post(f"/activities/{activity_id}/kudos", json={"reaction": "strong"}, headers=carol[1])

    feed = client.get("/activities/feed/friends", headers=bob[1]).json()
    row = next((r for r in feed["items"] if r["id"] == activity_id), None)
    assert row is not None
    # Bob is browsing — sees alice's run with two reactions.
    assert row["kudo_count"] == 2
    assert row["reactions"]["fire"] == 1
    assert row["reactions"]["strong"] == 1
    assert row["my_reaction"] == "fire"  # bob's own reaction


def test_same_reaction_again_is_already_given():
    alice = _register("a@example.com", "alice")
    bob = _register("b@example.com", "bob")
    _befriend(alice, bob, "bob")
    activity_id = _record_for(alice[1])
    client.post(f"/activities/{activity_id}/kudos", json={"reaction": "wow"}, headers=bob[1])
    response = client.post(f"/activities/{activity_id}/kudos", json={"reaction": "wow"}, headers=bob[1])
    body = response.json()
    assert body["already_given"] is True
