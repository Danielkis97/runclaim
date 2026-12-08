from __future__ import annotations

import os
from datetime import datetime, time, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, PushToken, now_utc
from app.db.session import SessionLocal, engine
from app.main import app
from app.services.reminders import run_reminders

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["PUSH_BACKEND"] = "console"
    os.environ["INTERNAL_API_TOKEN"] = "test-secret"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _register(email: str = "alice@example.com", username: str = "alice") -> tuple[str, dict]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _seed_token(db, user_id: str) -> None:
    db.add(PushToken(
        user_id=user_id,
        expo_token=f"ExponentPushToken[{user_id}]",
        platform="ios",
        created_at=now_utc(),
        last_seen_at=now_utc(),
    ))
    db.commit()


def _seed_activity(db, user_id: str, started_at: datetime, distance_m: float) -> None:
    db.add(Activity(
        id=f"act-{user_id}-{started_at.isoformat()}",
        user_id=user_id,
        type="run",
        started_at=started_at,
        ended_at=started_at + timedelta(minutes=30),
        duration_seconds=1800,
        moving_duration_seconds=1800,
        distance_m=distance_m,
        avg_speed_kmh=10.0,
        max_speed_kmh=12.0,
        avg_pace_sec_km=360,
        pause_ratio=0.0,
        gps_quality_score=0.9,
        anti_cheat_score=100,
        claim_integrity=1.0,
        is_valid_for_capture=True,
        analysis_status="ok",
    ))
    db.commit()


def test_streak_reminder_fires_in_evening_when_no_run_today():
    user_id, _ = _register()
    today = datetime.now(timezone.utc).date()
    # 3-day streak ending yesterday — no activity today yet.
    with SessionLocal() as db:
        _seed_token(db, user_id)
        for offset in (1, 2, 3):
            past = datetime.combine(today - timedelta(days=offset), time(10, 0), tzinfo=timezone.utc)
            _seed_activity(db, user_id, past, 5_000)

    evening = datetime.combine(today, time(19, 0), tzinfo=timezone.utc)
    with SessionLocal() as db:
        result = run_reminders(db, now=evening)
    assert result.streak_pushes >= 1
    assert result.candidates_seen == 1


def test_streak_reminder_dedupes_within_same_day():
    user_id, _ = _register()
    today = datetime.now(timezone.utc).date()
    with SessionLocal() as db:
        _seed_token(db, user_id)
        for offset in (1, 2, 3):
            past = datetime.combine(today - timedelta(days=offset), time(10, 0), tzinfo=timezone.utc)
            _seed_activity(db, user_id, past, 5_000)

    evening = datetime.combine(today, time(19, 0), tzinfo=timezone.utc)
    with SessionLocal() as db:
        first = run_reminders(db, now=evening)
        # 30 min later — should not refire.
        second = run_reminders(db, now=evening + timedelta(minutes=30))
    assert first.streak_pushes >= 1
    assert second.streak_pushes == 0


def test_overlapping_cron_does_not_double_push_streak(monkeypatch):
    """[#15] The real regression: under a hung/overlapping cron the SELECT
    pre-check (`_already_sent_today`) can return False for BOTH runs (neither
    sees the other's uncommitted row). We simulate that by forcing the pre-check
    to always say "not sent". The dedup_key UNIQUE constraint must still make the
    reminder fire exactly once. Without it, the second run would double-push."""
    import app.services.reminders as reminders_mod

    monkeypatch.setattr(reminders_mod, "_already_sent_today", lambda *a, **k: False)

    user_id, _ = _register()
    today = datetime.now(timezone.utc).date()
    with SessionLocal() as db:
        _seed_token(db, user_id)
        for offset in (1, 2, 3):
            past = datetime.combine(today - timedelta(days=offset), time(10, 0), tzinfo=timezone.utc)
            _seed_activity(db, user_id, past, 5_000)

    evening = datetime.combine(today, time(19, 0), tzinfo=timezone.utc)
    with SessionLocal() as db:
        first = run_reminders(db, now=evening)
    with SessionLocal() as db:
        second = run_reminders(db, now=evening)

    assert first.streak_pushes == 1
    assert second.streak_pushes == 0  # dedup_key blocked the re-push despite the pre-check passing

    # Exactly one streak_reminder row exists for the day.
    from app.db.models import NotificationLog

    with SessionLocal() as db:
        rows = (
            db.query(NotificationLog)
            .filter(NotificationLog.category == "streak_reminder", NotificationLog.user_id == user_id)
            .all()
        )
        assert len(rows) == 1
        assert rows[0].dedup_key == f"{user_id}:streak_reminder:{today.isoformat()}"


def test_send_to_user_dedup_key_is_atomic_fire_once():
    """[#15] Two independent sessions racing the same dedup_key — only one INSERT
    can win the unique constraint, so only one push is dispatched."""
    from app.services.push import send_to_user
    from app.db.models import NotificationLog

    user_id, _ = _register()
    with SessionLocal() as db:
        _seed_token(db, user_id)

    key = f"{user_id}:streak_reminder:2026-06-09"
    with SessionLocal() as db_a, SessionLocal() as db_b:
        a = send_to_user(db_a, user_id, "Streak", "body", category="streak_reminder", dedup_key=key)
        b = send_to_user(db_b, user_id, "Streak", "body", category="streak_reminder", dedup_key=key)

    assert a + b == 1  # exactly one dispatched (one token → one message)
    with SessionLocal() as db:
        rows = db.query(NotificationLog).filter(NotificationLog.dedup_key == key).all()
        assert len(rows) == 1


def test_streak_reminder_skipped_when_user_already_ran_today():
    user_id, _ = _register()
    today = datetime.now(timezone.utc).date()
    with SessionLocal() as db:
        _seed_token(db, user_id)
        for offset in (1, 2, 3):
            past = datetime.combine(today - timedelta(days=offset), time(10, 0), tzinfo=timezone.utc)
            _seed_activity(db, user_id, past, 5_000)
        # And one today already.
        _seed_activity(db, user_id, datetime.combine(today, time(8, 0), tzinfo=timezone.utc), 6_000)

    evening = datetime.combine(today, time(19, 0), tzinfo=timezone.utc)
    with SessionLocal() as db:
        result = run_reminders(db, now=evening)
    assert result.streak_pushes == 0


def test_streak_reminder_skipped_when_muted():
    user_id, h = _register()
    client.patch("/auth/me", json={"muted_push_categories": "streak_reminder"}, headers=h)
    today = datetime.now(timezone.utc).date()
    with SessionLocal() as db:
        _seed_token(db, user_id)
        for offset in (1, 2, 3):
            past = datetime.combine(today - timedelta(days=offset), time(10, 0), tzinfo=timezone.utc)
            _seed_activity(db, user_id, past, 5_000)
    evening = datetime.combine(today, time(19, 0), tzinfo=timezone.utc)
    with SessionLocal() as db:
        result = run_reminders(db, now=evening)
    assert result.streak_pushes == 0


def test_internal_endpoint_requires_token():
    response = client.post("/internal/run-reminders")
    assert response.status_code == 403


def test_internal_endpoint_with_valid_token():
    response = client.post("/internal/run-reminders", headers={"X-Internal-Token": "test-secret"})
    assert response.status_code == 200
    body = response.json()
    assert "streak_pushes" in body
    assert "goal_pushes" in body
    assert "candidates_seen" in body


def test_internal_endpoint_503_when_no_secret_configured():
    # Clear the env var for this one test, restore via the autouse fixture.
    os.environ.pop("INTERNAL_API_TOKEN", None)
    response = client.post("/internal/run-reminders", headers={"X-Internal-Token": "anything"})
    assert response.status_code == 503
