from __future__ import annotations

import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest

from app.db.base import Base
from app.db.models import Activity, CaptureEventModel, NotificationLog, PushToken, User
from app.db.session import SessionLocal, engine
from app.services.region_battle import iso_week_label, iso_week_window, iso_week_window_for_label
from app.services.weekly_recap import compute_weekly_recap, run_weekly_recap


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _activity(db, user_id, when, distance_m=2000.0):
    # Mirror test_region_battle.py's seed: set every non-null Activity column.
    a = Activity(
        id=str(uuid.uuid4()), user_id=user_id, type="run", distance_m=distance_m,
        duration_seconds=900, moving_duration_seconds=900, started_at=when,
        ended_at=when + timedelta(seconds=900), created_at=when,
        avg_speed_kmh=8.0, max_speed_kmh=10.0, avg_pace_sec_km=450, pause_ratio=0.0,
        gps_quality_score=0.9, anti_cheat_score=90, claim_integrity=0.9,
        is_valid_for_capture=True, analysis_status="ok",
    )
    db.add(a)
    return a


def _captures(db, user_id, activity_id, n, capture_type="neutral"):
    for _ in range(n):
        db.add(CaptureEventModel(
            activity_id=activity_id, user_id=user_id, h3_cell_id=str(uuid.uuid4()),
            new_owner_id=user_id, capture_type=capture_type, capture_score=1.0, points_awarded=1,
        ))


def test_iso_week_label_and_window_for_label_roundtrip():
    now = datetime(2026, 6, 17, 12, 0, tzinfo=timezone.utc)  # a Wednesday, ISO 2026-W25
    start, end = iso_week_window(now, "current")
    label = iso_week_label(start)
    assert label == "2026-W25"
    assert iso_week_window_for_label(label) == (start, end)
    with pytest.raises(ValueError):
        iso_week_window_for_label("not-a-week")


def test_compute_counts_real_captures_distance_runs_and_active():
    now = datetime(2026, 6, 17, 12, 0, tzinfo=timezone.utc)
    start, end = iso_week_window(now, "current")
    when = start + timedelta(days=1, hours=2)
    with SessionLocal() as db:
        u = User(id="u1", username="alice", region_code=None)
        db.add(u)
        a1 = _activity(db, "u1", when); a2 = _activity(db, "u1", when + timedelta(days=1))
        db.flush()
        _captures(db, "u1", a1.id, 5, "neutral")
        _captures(db, "u1", a1.id, 2, "takeover")
        _captures(db, "u1", a1.id, 3, "refresh")   # excluded
        _activity(db, "u1", start - timedelta(days=2))  # previous week, excluded
        db.commit()
        recap = compute_weekly_recap(db, db.get(User, "u1"), start, end, is_final=True)
    assert recap["captures"] == 7          # 5 + 2, not refresh
    assert recap["run_count"] == 2          # the two in-window activities
    assert recap["distance_m"] == 4000.0
    assert recap["active"] is True
    assert recap["is_final"] is True
    assert recap["week_label"] == "2026-W25"
    assert recap["bundesland"] is None       # no home region


def test_compute_inactive_when_no_runs_in_window():
    now = datetime(2026, 6, 17, 12, 0, tzinfo=timezone.utc)
    start, end = iso_week_window(now, "current")
    with SessionLocal() as db:
        db.add(User(id="u2", username="bob", region_code=None))
        db.commit()
        recap = compute_weekly_recap(db, db.get(User, "u2"), start, end, is_final=True)
    assert recap["active"] is False
    assert recap["captures"] == 0
    assert recap["run_count"] == 0


def test_compute_bundesland_and_streak_at_week_end():
    now = datetime(2026, 6, 17, 12, 0, tzinfo=timezone.utc)
    start, end = iso_week_window(now, "current")
    when = start + timedelta(hours=2)
    with SessionLocal() as db:
        # 3 Bayern members so the region qualifies in battle_entries.
        for i in range(3):
            uid = f"by{i}"
            db.add(User(id=uid, username=f"by{i}", region_code="DE-BY"))
            db.flush()
            a = _activity(db, uid, when); db.flush()
            _captures(db, uid, a.id, 4 if i == 0 else 2, "neutral")
        # Seed a Sunday (week-end) activity for by0 so streak-at-week-end is >= 1.
        sunday_run = end - timedelta(days=1) + timedelta(hours=10)
        a_sun = _activity(db, "by0", sunday_run); db.flush()
        db.commit()
        recap = compute_weekly_recap(db, db.get(User, "by0"), start, end, is_final=True)
    assert recap["bundesland"]["region_code"] == "DE-BY"
    assert recap["bundesland"]["name"] == "Bayern"
    assert recap["bundesland"]["rank"] == 1
    assert recap["bundesland"]["champion_region_code"] == "DE-BY"
    assert recap["bundesland"]["champion_name"] == "Bayern"
    assert recap["streak_days"] >= 1


def _with_token(db, user_id):
    db.add(PushToken(user_id=user_id, expo_token=f"ExpoTok[{user_id}]", platform="ios"))


def test_run_weekly_recap_pushes_active_once_and_is_idempotent(monkeypatch):
    monkeypatch.setenv("PUSH_BACKEND", "console")
    # "now" is a Monday; recap covers the prior ISO week.
    now = datetime(2026, 6, 22, 9, 0, tzinfo=timezone.utc)  # Monday 2026-W26
    start, end = iso_week_window(now, "last")
    when = start + timedelta(days=1, hours=2)
    with SessionLocal() as db:
        db.add(User(id="a", username="a", region_code=None)); _with_token(db, "a")
        db.add(User(id="idle", username="idle", region_code=None)); _with_token(db, "idle")
        db.add(User(id="notok", username="notok", region_code=None))  # no push token
        db.flush()
        act = _activity(db, "a", when); db.flush()
        _captures(db, "a", act.id, 3, "neutral")
        db.commit()

        r1 = run_weekly_recap(db, now=now)
        assert r1.users_examined == 2          # a + idle (notok has no token)
        assert r1.active_users == 1            # only a ran
        assert r1.pushes_sent == 1
        assert r1.already_sent == 0

        # Second run same week: dedup → no new push.
        r2 = run_weekly_recap(db, now=now)
        assert r2.pushes_sent == 0
        assert r2.already_sent == 1
        week_key = iso_week_label(start)
        assert (
            db.query(NotificationLog)
            .filter(NotificationLog.dedup_key == f"a:weekly_recap:{week_key}")
            .count()
            == 1
        )


def test_run_weekly_recap_exactly_once_under_dedup_race(monkeypatch):
    # Simulates the concurrent-cron race at the atomic-claim layer: two sends with
    # the same dedup_key → exactly one row, second returns 0 via IntegrityError.
    monkeypatch.setenv("PUSH_BACKEND", "console")
    from app.services.push import send_to_user
    with SessionLocal() as db:
        db.add(User(id="z", username="z")); _with_token(db, "z"); db.commit()
        key = "z:weekly_recap:2026-W26"
        first = send_to_user(db, "z", "t", "b", category="weekly_recap", dedup_key=key)
        second = send_to_user(db, "z", "t", "b", category="weekly_recap", dedup_key=key)
        assert first == 1 and second == 0
        assert db.query(NotificationLog).filter(NotificationLog.dedup_key == key).count() == 1


def test_run_weekly_recap_skips_muted(monkeypatch):
    monkeypatch.setenv("PUSH_BACKEND", "console")
    now = datetime(2026, 6, 22, 9, 0, tzinfo=timezone.utc)
    start, _ = iso_week_window(now, "last")
    when = start + timedelta(days=1)
    with SessionLocal() as db:
        db.add(User(id="m", username="m", region_code=None, muted_push_categories="weekly_recap"))
        _with_token(db, "m"); db.flush()
        act = _activity(db, "m", when); db.flush()
        _captures(db, "m", act.id, 2, "neutral")
        db.commit()
        r = run_weekly_recap(db, now=now)
        assert r.active_users == 1
        assert r.pushes_sent == 0   # muted → send_to_user returns 0, no dedup row written
        assert db.query(NotificationLog).filter(NotificationLog.user_id == "m").count() == 0


from fastapi.testclient import TestClient
from app.main import app

_client = TestClient(app)


def test_internal_run_weekly_recap_requires_token(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_TOKEN", "secret-xyz")
    assert _client.post("/internal/run-weekly-recap").status_code == 403
    r = _client.post("/internal/run-weekly-recap", headers={"X-Internal-Token": "secret-xyz"})
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"users_examined", "active_users", "pushes_sent", "already_sent"}
    # ADD 1a — wrong token while env var is still set must return 403.
    assert _client.post("/internal/run-weekly-recap", headers={"X-Internal-Token": "wrong-token"}).status_code == 403
    # ADD 1b — fail-closed: when INTERNAL_API_TOKEN is unset the endpoint must return 503.
    monkeypatch.delenv("INTERNAL_API_TOKEN", raising=False)
    assert _client.post("/internal/run-weekly-recap", headers={"X-Internal-Token": "anything"}).status_code == 503


def _register(email="rec@x.com", username="recuser"):
    body = _client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


def test_stats_weekly_recap_unauthenticated_is_rejected():
    # ADD 2 — missing bearer token must be rejected (401) while dev fallback is off.
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    assert _client.get("/stats/weekly-recap?week=last").status_code == 401


def test_stats_weekly_recap_aliases_and_validation():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    h = _register()
    last = _client.get("/stats/weekly-recap?week=last", headers=h)
    assert last.status_code == 200
    assert last.json()["is_final"] is True
    cur = _client.get("/stats/weekly-recap?week=current", headers=h)
    assert cur.status_code == 200
    assert cur.json()["is_final"] is False
    assert cur.json()["bundesland"] is None   # fresh user, no home region
    explicit = _client.get("/stats/weekly-recap?week=2026-W01", headers=h)
    assert explicit.status_code == 200
    assert explicit.json()["week_label"] == "2026-W01"
    assert explicit.json()["is_final"] is True   # 2026-W01 is in the past
    bad = _client.get("/stats/weekly-recap?week=nonsense", headers=h)
    assert bad.status_code == 400
    assert bad.json()["detail"] == "invalid_week"
