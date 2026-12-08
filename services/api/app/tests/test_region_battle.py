from __future__ import annotations

import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest

from app.db.base import Base
from app.db.models import Activity, CaptureEventModel, User
from app.db.session import SessionLocal, engine
from app.services.region_battle import battle_entries, iso_week_window


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _seed_member(db, region, captures, when, capture_type="neutral"):
    u = User(id=str(uuid.uuid4()), username=f"u{uuid.uuid4().hex[:6]}", region_code=region)
    db.add(u)
    a = Activity(id=str(uuid.uuid4()), user_id=u.id, type="run", distance_m=1000.0,
                 duration_seconds=600, moving_duration_seconds=600, started_at=when,
                 ended_at=when + timedelta(seconds=600), created_at=when,
                 avg_speed_kmh=6.0, max_speed_kmh=8.0, avg_pace_sec_km=600,
                 pause_ratio=0.0, gps_quality_score=0.9, anti_cheat_score=90,
                 claim_integrity=0.9, is_valid_for_capture=True, analysis_status="ok")
    db.add(a)
    for _ in range(captures):
        db.add(CaptureEventModel(
            activity_id=a.id, user_id=u.id, h3_cell_id=str(uuid.uuid4()),
            new_owner_id=u.id, capture_type=capture_type, capture_score=1.0, points_awarded=1,
        ))
    return u


def test_iso_week_window_current_and_last():
    now = datetime(2026, 6, 5, 12, 0, tzinfo=timezone.utc)  # a Friday
    cur_start, cur_end = iso_week_window(now, "current")
    assert cur_start == datetime(2026, 6, 1, tzinfo=timezone.utc)   # Monday 00:00
    assert cur_end == datetime(2026, 6, 8, tzinfo=timezone.utc)
    last_start, last_end = iso_week_window(now, "last")
    assert last_start == datetime(2026, 5, 25, tzinfo=timezone.utc)
    assert last_end == cur_start


def test_per_capita_is_size_neutral():
    now = datetime(2026, 6, 5, 12, 0, tzinfo=timezone.utc)
    start, end = iso_week_window(now, "current")
    when = start + timedelta(hours=1)
    with SessionLocal() as db:
        for _ in range(3):
            _seed_member(db, "DE-BY", 10, when)   # 3 runners @10 => score 10
        for _ in range(5):
            _seed_member(db, "DE-BW", 10, when)   # 5 runners @10 => score 10
        db.commit()
        entries = battle_entries(db, start, end)
    by = {e["region_code"]: e for e in entries}
    assert by["DE-BY"]["score"] == 10.0
    assert by["DE-BW"]["score"] == 10.0
    assert by["DE-BY"]["qualified"] and by["DE-BW"]["qualified"]


def test_min_participants_gates_qualification():
    now = datetime(2026, 6, 5, 12, 0, tzinfo=timezone.utc)
    start, end = iso_week_window(now, "current")
    when = start + timedelta(hours=1)
    with SessionLocal() as db:
        _seed_member(db, "DE-HB", 100, when)      # 1 runner, huge total -> NOT qualified
        for _ in range(3):
            _seed_member(db, "DE-SN", 2, when)     # 3 runners @2 -> qualified, score 2
        db.commit()
        entries = battle_entries(db, start, end)
    by = {e["region_code"]: e for e in entries}
    assert by["DE-HB"]["qualified"] is False
    assert by["DE-HB"]["rank"] is None
    assert by["DE-SN"]["qualified"] is True
    assert by["DE-SN"]["rank"] == 1


def test_window_excludes_other_weeks_and_capture_types():
    now = datetime(2026, 6, 5, 12, 0, tzinfo=timezone.utc)
    start, end = iso_week_window(now, "current")
    with SessionLocal() as db:
        for _ in range(3):
            _seed_member(db, "DE-BY", 5, start + timedelta(hours=1))            # counted
        _seed_member(db, "DE-BY", 50, start - timedelta(days=3))               # last week -> excluded
        for _ in range(3):
            _seed_member(db, "DE-BY", 5, start + timedelta(hours=1), capture_type="refresh")  # refresh -> excluded
        db.commit()
        entries = battle_entries(db, start, end)
    by = {e["region_code"]: e for e in entries}
    assert by["DE-BY"]["total_captures"] == 15   # 3*5 only
    assert by["DE-BY"]["active_members"] == 3


from fastapi.testclient import TestClient
from app.main import app

_client = TestClient(app)


def _register(email, username, region):
    body = _client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    h = {"Authorization": f"Bearer {body['access_token']}"}
    _client.patch("/auth/me", json={"region_code": region}, headers=h)
    return body["user"]["id"], h


def _seed_captures_for_user(db, user_id, n, when, capture_type="neutral"):
    import uuid as _uuid
    a = Activity(id=str(_uuid.uuid4()), user_id=user_id, type="run", distance_m=1000.0,
                 duration_seconds=600, moving_duration_seconds=600, started_at=when,
                 ended_at=when + timedelta(seconds=600), created_at=when,
                 avg_speed_kmh=6.0, max_speed_kmh=8.0, avg_pace_sec_km=600,
                 pause_ratio=0.0, gps_quality_score=0.9, anti_cheat_score=90,
                 claim_integrity=0.9, is_valid_for_capture=True, analysis_status="ok")
    db.add(a)
    for _ in range(n):
        db.add(CaptureEventModel(activity_id=a.id, user_id=user_id, h3_cell_id=str(_uuid.uuid4()),
                                 new_owner_id=user_id, capture_type=capture_type, capture_score=1.0, points_awarded=1))


def test_battle_endpoint_shows_my_region_and_contribution():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    now = datetime.now(timezone.utc)
    start, _ = iso_week_window(now, "current")
    when = start + timedelta(hours=1)
    # 3 Bayern members so it qualifies; the caller is one of them.
    uid1, h1 = _register("a@x.com", "alice", "DE-BY")
    uid2, _ = _register("b@x.com", "bob", "DE-BY")
    uid3, _ = _register("c@x.com", "carol", "DE-BY")
    with SessionLocal() as db:
        _seed_captures_for_user(db, uid1, 14, when)
        _seed_captures_for_user(db, uid2, 6, when)
        _seed_captures_for_user(db, uid3, 4, when)
        db.commit()
    r = _client.get("/regions/battle?week=current", headers=h1)
    assert r.status_code == 200
    body = r.json()
    assert body["my_region"]["region_code"] == "DE-BY"
    assert body["my_region"]["rank"] == 1
    assert body["my_region"]["active_members"] == 3
    assert body["champion"]["region_code"] == "DE-BY"
    assert body["my_contribution"]["captures"] == 14
    assert body["my_contribution"]["rank_in_region"] == 1   # 14 is the most
    assert body["my_region_top"][0]["captures"] == 14


def test_battle_endpoint_null_when_no_home_region():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    body = _client.post(
        "/auth/register",
        json={"email": "n@x.com", "username": "noregion", "password": "password123", "age_confirmed": True},
    ).json()
    h = {"Authorization": f"Bearer {body['access_token']}"}
    r = _client.get("/regions/battle", headers=h)
    assert r.status_code == 200
    assert r.json()["my_region"] is None
    assert r.json()["my_contribution"] is None
    assert r.json()["my_region_code"] is None


def test_battle_top_respects_anonymity_and_exposes_my_region_code():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    now = datetime.now(timezone.utc)
    start, _ = iso_week_window(now, "current")
    when = start + timedelta(hours=1)
    uid1, h1 = _register("anon@x.com", "anonrunner", "DE-BY")
    uid2, _ = _register("b2@x.com", "bob2", "DE-BY")
    uid3, _ = _register("c2@x.com", "carol2", "DE-BY")
    # uid1 opts into anonymous leaderboard
    _client.patch("/auth/me", json={"anonymous_leaderboard": True}, headers=h1)
    with SessionLocal() as db:
        _seed_captures_for_user(db, uid1, 20, when)  # top contributor, anonymous
        _seed_captures_for_user(db, uid2, 5, when)
        _seed_captures_for_user(db, uid3, 3, when)
        db.commit()
    body = _client.get("/regions/battle?week=current", headers=h1).json()
    assert body["my_region_code"] == "DE-BY"
    top = body["my_region_top"][0]
    assert top["user_id"] == uid1
    assert top["is_anonymous"] is True
    assert top["display_name"].startswith("runner-")
    assert "anonrunner" not in top["display_name"]
