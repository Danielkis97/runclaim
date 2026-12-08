from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest

from app.db.base import Base
from app.db.models import Activity, NotificationLog, PushToken, User
from app.db.session import SessionLocal, engine
from app.services.push import is_category_muted


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def test_is_category_muted():
    muted = User(id="m", username="m", muted_push_categories="comeback_nudge,kudos")
    plain = User(id="p", username="p", muted_push_categories=None)
    assert is_category_muted(muted, "comeback_nudge") is True
    assert is_category_muted(muted, "weekly_recap") is False
    assert is_category_muted(plain, "comeback_nudge") is False
    assert is_category_muted(None, "comeback_nudge") is False
    # non-muted mutable category
    assert is_category_muted(muted, "territory_attack") is False


# ---------------------------------------------------------------------------
# Task 2: _last_activity_at, _already_nudged_since, _comeback_copy
# ---------------------------------------------------------------------------

from app.services.comeback import _last_activity_at, _already_nudged_since, _comeback_copy


def _seed_activity(db, uid, when, status="valid_capture"):
    n = db.query(Activity).filter(Activity.user_id == uid).count()
    db.add(Activity(
        id=f"{uid}-act-{n}", user_id=uid, type="jog", started_at=when, ended_at=when,
        duration_seconds=60, moving_duration_seconds=60, distance_m=100, avg_speed_kmh=5,
        max_speed_kmh=8, avg_pace_sec_km=720, pause_ratio=0, gps_quality_score=0.9,
        anti_cheat_score=90, claim_integrity=0.5, is_valid_for_capture=True, analysis_status=status,
    ))
    db.flush()


def test_last_activity_at_aware_and_max():
    with SessionLocal() as db:
        db.add(User(id="u1", username="u1"))
        _seed_activity(db, "u1", datetime(2026, 5, 1, tzinfo=timezone.utc))
        _seed_activity(db, "u1", datetime(2026, 5, 20, tzinfo=timezone.utc))
        _seed_activity(db, "u1", datetime(2026, 5, 10, tzinfo=timezone.utc), status="error")  # excluded
        db.commit()
        last = _last_activity_at(db, "u1")
        assert last is not None and last.tzinfo is not None       # UTC-aware (SQLite-safe)
        assert last == datetime(2026, 5, 20, tzinfo=timezone.utc)  # max non-error
        assert _last_activity_at(db, "nobody") is None


def test_already_nudged_since():
    with SessionLocal() as db:
        db.add(User(id="u1", username="u1"))
        db.flush()
        since = datetime(2026, 5, 1, tzinfo=timezone.utc)
        assert _already_nudged_since(db, "u1", since) is False
        db.add(NotificationLog(user_id="u1", category="comeback_nudge", title="t", body="b",
                               created_at=datetime(2026, 5, 5, tzinfo=timezone.utc)))
        db.commit()
        assert _already_nudged_since(db, "u1", since) is True
        assert _already_nudged_since(db, "u1", datetime(2026, 6, 1, tzinfo=timezone.utc)) is False  # after the log


def test_comeback_copy():
    now = datetime(2026, 6, 1, tzinfo=timezone.utc)
    with SessionLocal() as db:
        db.add(User(id="u1", username="u1"))
        db.flush()
        db.commit()
        with SessionLocal() as db2:
            user = db2.get(User, "u1")
            # no streak -> no hook
            title, body = _comeback_copy(db2, user, now - timedelta(days=14, hours=2), now)
            assert title == "Wir vermissen dich! 👋"
            assert body == "Deine letzte Tour ist 14 Tage her."   # whole days (14d 2h -> 14)
            # > 365 days -> phrasing cap
            _, body2 = _comeback_copy(db2, user, now - timedelta(days=400), now)
            assert body2 == "Deine letzte Tour ist über einem Jahr her."

    # streak-hook boundary: longest_days == 2 -> no hook
    with SessionLocal() as db:
        db.add(User(id="u2", username="u2"))
        _seed_activity(db, "u2", datetime(2026, 1, 1, tzinfo=timezone.utc))
        _seed_activity(db, "u2", datetime(2026, 1, 2, tzinfo=timezone.utc))
        db.commit()
        user2 = db.get(User, "u2")
        _, body3 = _comeback_copy(db, user2, now - timedelta(days=14), now)
        # longest_days == 2 is below the >= 3 threshold: no hook sentence appended
        assert body3 == "Deine letzte Tour ist 14 Tage her."

    # streak-hook boundary: longest_days == 3 -> hook present
    with SessionLocal() as db:
        db.add(User(id="u3", username="u3"))
        _seed_activity(db, "u3", datetime(2026, 1, 1, tzinfo=timezone.utc))
        _seed_activity(db, "u3", datetime(2026, 1, 2, tzinfo=timezone.utc))
        _seed_activity(db, "u3", datetime(2026, 1, 3, tzinfo=timezone.utc))
        db.commit()
        user3 = db.get(User, "u3")
        _, body4 = _comeback_copy(db, user3, now - timedelta(days=14), now)
        # longest_days == 3 meets the >= 3 threshold: hook sentence must be appended
        assert body4 == "Deine letzte Tour ist 14 Tage her. Deine Bestserie: 3 Tage — Zeit für eine neue."


# ---------------------------------------------------------------------------
# Task 3: run_comeback_nudges driver + ComebackRunResult
# ---------------------------------------------------------------------------

from app.services.comeback import run_comeback_nudges, ComebackRunResult


def _with_token(db, uid, banned=False, muted=None):
    db.add(User(id=uid, username=uid, is_banned=banned, muted_push_categories=muted))
    db.add(PushToken(user_id=uid, expo_token=f"ExpoTok[{uid}]", platform="ios"))
    db.flush()


def test_run_lapsed_user_gets_nudge():
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 17, 0, tzinfo=timezone.utc)
    with SessionLocal() as db:
        _with_token(db, "u1")
        _seed_activity(db, "u1", now - timedelta(days=20))
        db.commit()
        r = run_comeback_nudges(db, now=now)
        assert r.lapsed_users == 1 and r.pushes_sent == 1
        assert db.query(NotificationLog).filter_by(user_id="u1", category="comeback_nudge").count() == 1


def test_run_active_user_no_nudge():
    now = datetime(2026, 6, 1, 17, 0, tzinfo=timezone.utc)
    with SessionLocal() as db:
        _with_token(db, "u1")
        _seed_activity(db, "u1", now - timedelta(days=3))   # within threshold
        db.commit()
        r = run_comeback_nudges(db, now=now)
        assert r.lapsed_users == 0 and r.pushes_sent == 0


def test_run_never_activated_no_nudge():
    now = datetime(2026, 6, 1, 17, 0, tzinfo=timezone.utc)
    with SessionLocal() as db:
        _with_token(db, "u1")   # token but zero activities
        db.commit()
        r = run_comeback_nudges(db, now=now)
        assert r.lapsed_users == 0 and r.pushes_sent == 0


def test_run_banned_and_muted_and_notoken():
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 17, 0, tzinfo=timezone.utc)
    with SessionLocal() as db:
        _with_token(db, "banned", banned=True)
        _seed_activity(db, "banned", now - timedelta(days=20))
        _with_token(db, "muted", muted="comeback_nudge")
        _seed_activity(db, "muted", now - timedelta(days=20))
        db.add(User(id="notok", username="notok"))
        db.flush()
        _seed_activity(db, "notok", now - timedelta(days=20))  # no token
        db.commit()
        r = run_comeback_nudges(db, now=now)
        assert db.query(NotificationLog).filter_by(category="comeback_nudge").count() == 0
        assert r.pushes_sent == 0 and r.muted_users == 1            # muted counted, banned skipped, notok not a candidate
        assert "notok" not in {row[0] for row in db.query(PushToken.user_id).all()}


def test_run_episode_dedup_and_late_cron():
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 17, 0, tzinfo=timezone.utc)
    with SessionLocal() as db:
        _with_token(db, "u1")
        _seed_activity(db, "u1", now - timedelta(days=16))  # threshold 14: cron "missed" day 14
        db.commit()
        assert run_comeback_nudges(db, now=now).pushes_sent == 1   # late cron still fires once
        r2 = run_comeback_nudges(db, now=now)
        assert r2.already_nudged == 1 and r2.pushes_sent == 0      # episode dedup
        assert db.query(NotificationLog).filter_by(user_id="u1", category="comeback_nudge").count() == 1


def test_run_threshold_boundary():
    now = datetime(2026, 6, 1, 17, 0, tzinfo=timezone.utc)
    with SessionLocal() as db:
        _with_token(db, "edge")
        _seed_activity(db, "edge", now - timedelta(days=14))   # exactly threshold -> lapsed
        _with_token(db, "in")
        _seed_activity(db, "in", now - timedelta(days=13))        # within -> active
        db.commit()
        os.environ["PUSH_BACKEND"] = "console"
        r = run_comeback_nudges(db, now=now)
        assert "edge" in {n.user_id for n in db.query(NotificationLog).filter_by(category="comeback_nudge").all()}
        assert "in" not in {n.user_id for n in db.query(NotificationLog).filter_by(category="comeback_nudge").all()}


# ---------------------------------------------------------------------------
# Task 4: POST /internal/run-comeback-nudges endpoint
# ---------------------------------------------------------------------------

from fastapi.testclient import TestClient
from app.main import app

_client = TestClient(app)


def test_endpoint_requires_token(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_TOKEN", "secret")
    assert _client.post("/internal/run-comeback-nudges").status_code == 403
    assert _client.post("/internal/run-comeback-nudges", headers={"X-Internal-Token": "wrong"}).status_code == 403
    monkeypatch.delenv("INTERNAL_API_TOKEN", raising=False)
    assert _client.post("/internal/run-comeback-nudges", headers={"X-Internal-Token": "x"}).status_code == 503


def test_endpoint_runs(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_TOKEN", "test-token")
    resp = _client.post("/internal/run-comeback-nudges", headers={"X-Internal-Token": "test-token"})
    assert resp.status_code == 200
    assert set(resp.json()) == {"candidates_seen", "lapsed_users", "pushes_sent", "already_nudged", "muted_users"}
