from __future__ import annotations

import os
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, now_utc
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


def _auth(email: str, username: str) -> tuple[str, dict]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _befriend(h_a: dict, h_b: dict, username_b: str) -> None:
    req = client.post("/friends/request", json={"username": username_b}, headers=h_a).json()
    client.post(f"/friends/{req['id']}/accept", headers=h_b)


def test_me_defaults_to_stats_private():
    _, h = _auth("me@example.com", "meuser")
    body = client.get("/auth/me", headers=h).json()
    assert body.get("show_public_stats") is False


def test_stranger_does_not_see_stats_by_default():
    owner_id, _ = _auth("owner@example.com", "owner")
    _, h_stranger = _auth("stranger@example.com", "stranger")
    body = client.get(f"/users/{owner_id}/profile", headers=h_stranger).json()
    # public_profile defaults True so the profile itself is visible, but the
    # lifetime stats are opt-in (show_public_stats defaults False).
    assert body["stats_public"] is False
    assert body["lifetime"] is None


def test_owner_always_sees_own_stats():
    owner_id, h_owner = _auth("owner@example.com", "owner")
    body = client.get(f"/users/{owner_id}/profile", headers=h_owner).json()
    assert body["lifetime"] is not None
    assert "distance_m" in body["lifetime"]


def test_friend_sees_stats_without_opt_in():
    owner_id, h_owner = _auth("owner@example.com", "owner")
    _, h_friend = _auth("friend@example.com", "friendo")
    _befriend(h_owner, h_friend, "friendo")
    body = client.get(f"/users/{owner_id}/profile", headers=h_friend).json()
    assert body["lifetime"] is not None


def test_stranger_sees_stats_after_owner_opts_in():
    owner_id, h_owner = _auth("owner@example.com", "owner")
    _, h_stranger = _auth("stranger@example.com", "stranger")
    patched = client.patch("/auth/me", json={"show_public_stats": True}, headers=h_owner)
    assert patched.status_code == 200, patched.text
    assert patched.json()["show_public_stats"] is True
    body = client.get(f"/users/{owner_id}/profile", headers=h_stranger).json()
    assert body["stats_public"] is True
    assert body["lifetime"] is not None
    assert body["lifetime"]["run_count"] == 0


def _seed_activity(user_id: str, activity_id: str) -> None:
    with SessionLocal() as db:
        db.add(Activity(
            id=activity_id, user_id=user_id, type="run",
            started_at=now_utc(), ended_at=now_utc(),
            duration_seconds=600, moving_duration_seconds=600,
            distance_m=2000, avg_speed_kmh=12, max_speed_kmh=15,
            avg_pace_sec_km=300, pause_ratio=0, gps_quality_score=0.9,
            anti_cheat_score=90, claim_integrity=0.5,
            is_valid_for_capture=True, analysis_status="valid_capture",
        ))
        db.commit()


def test_pinned_activity_idor_rejected():
    """User B must NOT be able to pin user A's activity on their own profile."""
    user_a_id, _ = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")

    _seed_activity(user_a_id, "act-alice-1")

    # Bob tries to pin Alice's activity on his own profile → 400
    resp = client.patch("/auth/me", json={"pinned_activity_id": "act-alice-1"}, headers=h_b)
    assert resp.status_code == 400
    assert resp.json()["detail"] == "pinned_activity_not_found"


def test_pinned_activity_clears_with_empty_string():
    """Sending an empty string for pinned_activity_id clears the pin (200)."""
    _, h = _auth("c@example.com", "charlie")
    resp = client.patch("/auth/me", json={"pinned_activity_id": ""}, headers=h)
    assert resp.status_code == 200
    assert resp.json()["pinned_activity_id"] is None


def test_pinned_activity_own_activity_accepted():
    """A user can pin their own activity and it persists."""
    user_id, h = _auth("d@example.com", "diana")
    _seed_activity(user_id, "act-diana-1")

    resp = client.patch("/auth/me", json={"pinned_activity_id": "act-diana-1"}, headers=h)
    assert resp.status_code == 200
    assert resp.json()["pinned_activity_id"] == "act-diana-1"
