from __future__ import annotations

import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, GpsPointModel, GroupCaptureCredit, RunGroup
from app.db.session import SessionLocal, engine
from app.main import app

client = TestClient(app)

# The capturer's run in _activity_in_berlin ends at this instant. Co-capture
# credit centres its ±window on the activity's end (the capture moment), NOT on
# upload/analysis time — so co-members must be anchored here, well in the past
# relative to the test's wall-clock (which also exercises the delayed-upload case).
ACTIVITY_ENDED_AT = datetime(2026, 5, 26, 12, 10, 0, tzinfo=timezone.utc)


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


def _create_group(h: dict, name: str = "Crew") -> dict:
    return client.post("/groups", json={"name": name}, headers=h).json()


def _activity_in_berlin(seed: str = "A") -> dict:
    """Closed loop around Berlin Mitte. The square is small enough that
    the loop-detection pipeline accepts it and emits captured cells."""
    return {
        "id": f"{seed}-{uuid.uuid4()}",
        "type": "run",
        "started_at": "2026-05-26T12:00:00Z",
        "ended_at": "2026-05-26T12:10:00Z",
        "duration_seconds": 600,
        "distance_m": 1200.0,
        "avg_speed_kmh": 8.0,
        "max_speed_kmh": 10.0,
        "avg_pace_sec_km": 450,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T12:00:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4050, "timestamp": "2026-05-26T12:02:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4115, "timestamp": "2026-05-26T12:05:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 90, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4115, "timestamp": "2026-05-26T12:07:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 180, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T12:10:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 270, "provider": "fused"},
        ],
    }


def _seed_co_member_gps(
    co_user_id: str,
    lat: float = 52.5223,
    lng: float = 13.4082,
    when: datetime | None = None,
) -> str:
    """Insert a minimal Activity + GpsPointModel rows for the co-member so
    the credit logic can find their position. Bypassing /activities/analyze
    keeps the co-member from capturing the same cells as the capturer (which
    would otherwise protect-block the capturer's attempt and zero out
    captured_cells, defeating the credit check).

    Returns the activity primary-key string.
    """
    moment = when or ACTIVITY_ENDED_AT
    activity_pk = f"{co_user_id}:{uuid.uuid4()}"
    with SessionLocal() as db:
        activity = Activity(
            id=activity_pk,
            user_id=co_user_id,
            type="run",
            started_at=moment - timedelta(minutes=5),
            ended_at=moment,
            duration_seconds=300,
            moving_duration_seconds=300,
            distance_m=500.0,
            avg_speed_kmh=6.0,
            max_speed_kmh=8.0,
            avg_pace_sec_km=600,
            pause_ratio=0.0,
            gps_quality_score=95.0,
            anti_cheat_score=90,
            claim_integrity=1.0,
            is_valid_for_capture=False,
            analysis_status="valid_activity_no_capture",
        )
        db.add(activity)
        # Two GPS points at the same lat/lng across the window so the credit
        # logic sees the co-member sitting in that cell.
        for offset in (0, 30):
            db.add(GpsPointModel(
                activity_id=activity_pk,
                lat=lat,
                lng=lng,
                timestamp=moment - timedelta(seconds=offset),
                accuracy_m=5.0,
                speed_mps=1.4,
                provider="fused",
            ))
        db.commit()
    return activity_pk


# ---------------------------------------------------------------------------


def test_co_capture_credit_created_when_co_member_inside_cell():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    client.post(f"/groups/{group['id']}/start", headers=h_a)

    # Seed Bob inside Alice's would-be capture polygon, in the time window.
    _seed_co_member_gps(user_b_id)
    client.post("/activities/analyze", json=_activity_in_berlin(seed="A"), headers=h_a)

    with SessionLocal() as db:
        credits = db.query(GroupCaptureCredit).filter(GroupCaptureCredit.co_user_id == user_b_id).all()
        assert len(credits) >= 1


def test_credit_follows_activity_time_not_upload_time():
    """[wave2-A] A delayed upload must still credit co-members. The capturer's run
    happened at ACTIVITY_ENDED_AT (weeks before this test's wall-clock), and the
    co-member's GPS is timestamped at that same real moment. Because the window
    now centres on the activity's end (not 'now'), the credit is created."""
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    client.post(f"/groups/{group['id']}/start", headers=h_a)

    # Co-member anchored on the capture moment, far from upload/now.
    _seed_co_member_gps(user_b_id, when=ACTIVITY_ENDED_AT)
    client.post("/activities/analyze", json=_activity_in_berlin(seed="A"), headers=h_a)

    with SessionLocal() as db:
        assert db.query(GroupCaptureCredit).filter(GroupCaptureCredit.co_user_id == user_b_id).count() >= 1


def test_no_credit_when_co_member_outside_window():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    client.post(f"/groups/{group['id']}/start", headers=h_a)

    # Backdate Bob 10 minutes from the capture moment — outside the ±60 s window.
    _seed_co_member_gps(user_b_id, when=ACTIVITY_ENDED_AT - timedelta(minutes=10))
    client.post("/activities/analyze", json=_activity_in_berlin(seed="A"), headers=h_a)

    with SessionLocal() as db:
        assert db.query(GroupCaptureCredit).filter(GroupCaptureCredit.co_user_id == user_b_id).count() == 0


def test_no_credit_when_co_member_in_different_cell():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    client.post(f"/groups/{group['id']}/start", headers=h_a)

    # Bob in Hamburg, Alice captures Berlin — different cells entirely.
    _seed_co_member_gps(user_b_id, lat=53.5511, lng=9.9937)
    client.post("/activities/analyze", json=_activity_in_berlin(seed="A"), headers=h_a)

    with SessionLocal() as db:
        assert db.query(GroupCaptureCredit).filter(GroupCaptureCredit.co_user_id == user_b_id).count() == 0


def test_no_credit_when_group_only_in_lobby():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    # NB: no /start call — group stays in lobby.
    _seed_co_member_gps(user_b_id)
    client.post("/activities/analyze", json=_activity_in_berlin(seed="A"), headers=h_a)

    with SessionLocal() as db:
        assert db.query(GroupCaptureCredit).count() == 0


def test_three_members_two_credits_for_capturer():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    user_c_id, h_c = _auth("c@example.com", "carol")
    group = _create_group(h_a)
    code = group["invite_code"]
    client.post("/groups/join", json={"invite_code": code}, headers=h_b)
    client.post("/groups/join", json={"invite_code": code}, headers=h_c)
    client.post(f"/groups/{group['id']}/start", headers=h_a)

    _seed_co_member_gps(user_b_id)
    _seed_co_member_gps(user_c_id)
    client.post("/activities/analyze", json=_activity_in_berlin(seed="A"), headers=h_a)

    with SessionLocal() as db:
        bob_credits = db.query(GroupCaptureCredit).filter(GroupCaptureCredit.co_user_id == user_b_id).count()
        carol_credits = db.query(GroupCaptureCredit).filter(GroupCaptureCredit.co_user_id == user_c_id).count()
        assert bob_credits >= 1
        assert carol_credits >= 1


def test_capture_without_group_does_not_error():
    """User runs solo, no group at all — credit code must short-circuit
    silently."""
    _, h_a = _auth("a@example.com", "alice")
    response = client.post("/activities/analyze", json=_activity_in_berlin(seed="A"), headers=h_a)
    assert response.status_code == 200
    with SessionLocal() as db:
        assert db.query(GroupCaptureCredit).count() == 0


def test_personal_stats_surfaces_group_co_captures():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    client.post(f"/groups/{group['id']}/start", headers=h_a)

    _seed_co_member_gps(user_b_id)
    client.post("/activities/analyze", json=_activity_in_berlin(seed="A"), headers=h_a)

    body = client.get("/stats/personal", headers=h_b).json()
    assert body["records"]["group_co_captures"] >= 1
