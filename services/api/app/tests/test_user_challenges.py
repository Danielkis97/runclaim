from __future__ import annotations

import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, CaptureEventModel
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


def _register(email: str = "alice@example.com", username: str = "alice") -> dict:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


def _create_payload(metric: str = "distance_m", target: float = 10000, days: int = 7) -> dict:
    now = datetime.now(timezone.utc)
    return {
        "title": "Test Challenge",
        "metric": metric,
        "target": target,
        # 30 days back so the dummy activities in this suite (timestamped
        # at 2026-05-26T10:00) fall safely inside the window.
        "starts_at": (now - timedelta(days=30)).isoformat(),
        "ends_at": (now + timedelta(days=days)).isoformat(),
    }


def test_create_auto_joins_creator():
    h = _register()
    response = client.post("/challenges", json=_create_payload(), headers=h)
    assert response.status_code == 201
    body = response.json()
    assert body["title"] == "Test Challenge"
    assert len(body["members"]) == 1


def test_invalid_metric_rejected():
    h = _register()
    payload = _create_payload(metric="bogus")
    response = client.post("/challenges", json=payload, headers=h)
    assert response.status_code == 400


def test_window_too_long_rejected():
    h = _register()
    payload = _create_payload(days=400)
    response = client.post("/challenges", json=payload, headers=h)
    assert response.status_code == 400


def test_ends_before_start_rejected():
    h = _register()
    now = datetime.now(timezone.utc)
    payload = {
        "title": "Bad",
        "metric": "distance_m",
        "target": 1000,
        "starts_at": (now + timedelta(days=2)).isoformat(),
        "ends_at": now.isoformat(),
    }
    response = client.post("/challenges", json=payload, headers=h)
    assert response.status_code == 400


def test_friend_can_join_and_appears_in_members():
    h_a = _register()
    h_b = _register("b@example.com", "bob")
    challenge_id = client.post("/challenges", json=_create_payload(), headers=h_a).json()["id"]
    response = client.post(f"/challenges/{challenge_id}/join", headers=h_b)
    assert response.status_code == 201
    body = client.get(f"/challenges/{challenge_id}", headers=h_a).json()
    assert len(body["members"]) == 2


def test_join_twice_returns_already_joined():
    h_a = _register()
    h_b = _register("b@example.com", "bob")
    challenge_id = client.post("/challenges", json=_create_payload(), headers=h_a).json()["id"]
    client.post(f"/challenges/{challenge_id}/join", headers=h_b)
    response = client.post(f"/challenges/{challenge_id}/join", headers=h_b)
    assert response.status_code == 201
    assert response.json().get("already_joined") is True


def test_scope_joined_vs_open():
    h_a = _register()
    h_b = _register("b@example.com", "bob")
    client.post("/challenges", json=_create_payload(), headers=h_a)
    joined_a = client.get("/challenges?scope=joined", headers=h_a).json()
    joined_b = client.get("/challenges?scope=joined", headers=h_b).json()
    open_b = client.get("/challenges?scope=open", headers=h_b).json()
    assert len(joined_a["items"]) == 1
    assert joined_b["items"] == []
    assert len(open_b["items"]) == 1


def test_leave_challenge():
    h_a = _register()
    h_b = _register("b@example.com", "bob")
    challenge_id = client.post("/challenges", json=_create_payload(), headers=h_a).json()["id"]
    client.post(f"/challenges/{challenge_id}/join", headers=h_b)
    response = client.delete(f"/challenges/{challenge_id}/join", headers=h_b)
    assert response.status_code == 204
    body = client.get(f"/challenges/{challenge_id}", headers=h_a).json()
    assert len(body["members"]) == 1


def test_delete_creator_only():
    h_a = _register()
    h_b = _register("b@example.com", "bob")
    challenge_id = client.post("/challenges", json=_create_payload(), headers=h_a).json()["id"]
    client.post(f"/challenges/{challenge_id}/join", headers=h_b)
    # Non-creator can't delete.
    response = client.delete(f"/challenges/{challenge_id}", headers=h_b)
    assert response.status_code == 403
    # Creator can.
    response = client.delete(f"/challenges/{challenge_id}", headers=h_a)
    assert response.status_code == 204


def test_non_member_cannot_see_challenge_members():
    """GET /challenges/{id} must hide the member list from non-members."""
    h_creator = _register()
    h_outsider = _register("outsider@example.com", "outsider")
    challenge_id = client.post("/challenges", json=_create_payload(), headers=h_creator).json()["id"]

    # The outsider has not joined, so they should NOT see the member list
    resp = client.get(f"/challenges/{challenge_id}", headers=h_outsider).json()
    assert "members" not in resp or resp.get("members") is None or resp.get("members") == []


def test_member_can_see_challenge_members():
    """After joining, a member (and the creator) must see the member list."""
    h_creator = _register()
    h_joiner = _register("joiner@example.com", "joiner")
    challenge_id = client.post("/challenges", json=_create_payload(), headers=h_creator).json()["id"]

    # Creator is auto-joined so should see members
    creator_resp = client.get(f"/challenges/{challenge_id}", headers=h_creator).json()
    assert "members" in creator_resp
    assert len(creator_resp["members"]) >= 1

    # Joiner joins, then should also see members
    client.post(f"/challenges/{challenge_id}/join", headers=h_joiner)
    joiner_resp = client.get(f"/challenges/{challenge_id}", headers=h_joiner).json()
    assert "members" in joiner_resp
    assert len(joiner_resp["members"]) >= 2


def test_progress_distance_tracks_recorded_activities():
    h = _register()
    challenge_id = client.post("/challenges", json=_create_payload(metric="activities", target=2), headers=h).json()["id"]
    for _ in range(2):
        activity_id = str(uuid.uuid4())
        client.post(
            "/activities/analyze",
            json={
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
            },
            headers=h,
        )
    body = client.get(f"/challenges/{challenge_id}", headers=h).json()
    assert body["members"][0]["current"] == 2
    assert body["members"][0]["completed"] is True


def test_progress_captures_counts_only_real_captures():
    # blocked / refresh / private capture-events must NOT count toward a
    # captures challenge — only neutral + takeover are real captures.
    reg = client.post(
        "/auth/register",
        json={"email": "caps@example.com", "username": "caps", "password": "password123", "age_confirmed": True},
    ).json()
    h = {"Authorization": f"Bearer {reg['access_token']}"}
    uid = reg["user"]["id"]
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        db.add(Activity(
            id="cap-act", user_id=uid, type="run", started_at=now - timedelta(days=1), ended_at=now - timedelta(days=1),
            duration_seconds=600, moving_duration_seconds=600, distance_m=1000, avg_speed_kmh=6, max_speed_kmh=8,
            avg_pace_sec_km=600, pause_ratio=0, gps_quality_score=0.9, anti_cheat_score=95, claim_integrity=1.0,
            is_valid_for_capture=True, analysis_status="valid_capture",
        ))
        db.commit()
        for i, ctype in enumerate(["neutral", "takeover", "blocked_protected", "refresh", "private"]):
            db.add(CaptureEventModel(
                activity_id="cap-act", user_id=uid, h3_cell_id=f"c{i}", new_owner_id=uid,
                capture_type=ctype, capture_score=1.0, points_awarded=1,
            ))
        db.commit()
    challenge_id = client.post("/challenges", json=_create_payload(metric="captures", target=10), headers=h).json()["id"]
    body = client.get(f"/challenges/{challenge_id}", headers=h).json()
    assert body["members"][0]["current"] == 2  # only neutral + takeover, not all 5 events
