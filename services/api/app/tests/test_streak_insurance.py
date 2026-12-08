from __future__ import annotations

import os
from datetime import date, datetime, time, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, User
from app.db.session import SessionLocal, engine
from app.main import app
from app.services.fitness import streak

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _register() -> tuple[str, dict]:
    body = client.post(
        "/auth/register",
        json={"email": "alice@example.com", "username": "alice", "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _seed(db, user_id: str, day: date) -> None:
    started = datetime.combine(day, time(10, 0), tzinfo=timezone.utc)
    db.add(Activity(
        id=f"act-{user_id}-{day.isoformat()}",
        user_id=user_id,
        type="run",
        started_at=started,
        ended_at=started + timedelta(minutes=30),
        duration_seconds=1800,
        moving_duration_seconds=1800,
        distance_m=5_000,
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


def test_grace_bridges_one_missing_day():
    user_id, _ = _register()
    today = date(2026, 6, 15)
    # Days: today, today-1, MISSING today-2, today-3, today-4 → with grace
    # the streak should be 4 (today + today-1 + today-3 + today-4), bridging
    # the missing day in the same month.
    with SessionLocal() as db:
        for offset in (0, 1, 3, 4):
            _seed(db, user_id, today - timedelta(days=offset))

    with SessionLocal() as db:
        result = streak(db, user_id, today=today)
    assert result.current_days == 4
    assert result.grace_available is True  # not yet persisted because persist_grace=False


def test_grace_persists_when_flag_set():
    user_id, _ = _register()
    today = date(2026, 6, 15)
    with SessionLocal() as db:
        for offset in (0, 1, 3, 4):
            _seed(db, user_id, today - timedelta(days=offset))

    with SessionLocal() as db:
        result = streak(db, user_id, today=today, persist_grace=True)
    assert result.current_days == 4
    with SessionLocal() as db:
        user = db.get(User, user_id)
        assert user.streak_grace_used_month == "2026-06"


def test_grace_already_used_blocks_bridge():
    user_id, _ = _register()
    today = date(2026, 6, 15)
    with SessionLocal() as db:
        user = db.get(User, user_id)
        user.streak_grace_used_month = "2026-06"
        db.commit()
        for offset in (0, 1, 3, 4):
            _seed(db, user_id, today - timedelta(days=offset))

    with SessionLocal() as db:
        result = streak(db, user_id, today=today)
    # Without grace the streak ends at the gap → only today + today-1 count.
    assert result.current_days == 2
    assert result.grace_available is False


def test_grace_from_previous_month_doesnt_carry():
    user_id, _ = _register()
    today = date(2026, 6, 15)
    with SessionLocal() as db:
        user = db.get(User, user_id)
        user.streak_grace_used_month = "2026-05"  # different month
        db.commit()
        for offset in (0, 1, 3, 4):
            _seed(db, user_id, today - timedelta(days=offset))

    with SessionLocal() as db:
        result = streak(db, user_id, today=today)
    # Fresh month → grace re-available → bridge works.
    assert result.current_days == 4
    assert result.grace_available is True


def test_no_gap_doesnt_consume_grace():
    user_id, _ = _register()
    today = date(2026, 6, 15)
    with SessionLocal() as db:
        for offset in range(5):
            _seed(db, user_id, today - timedelta(days=offset))

    with SessionLocal() as db:
        result = streak(db, user_id, today=today, persist_grace=True)
    assert result.current_days == 5
    with SessionLocal() as db:
        user = db.get(User, user_id)
        assert user.streak_grace_used_month is None


def test_two_day_gap_does_not_consume_grace():
    # today, today-1, [MISSING today-2 AND today-3], today-4, today-5.
    # A single grace day cannot bridge a 2-day gap, so the streak breaks at 2
    # and the monthly grace must stay UNUSED (it would otherwise be wasted).
    user_id, _ = _register()
    today = date(2026, 6, 15)
    with SessionLocal() as db:
        for offset in (0, 1, 4, 5):
            _seed(db, user_id, today - timedelta(days=offset))

    with SessionLocal() as db:
        result = streak(db, user_id, today=today, persist_grace=True)
    assert result.current_days == 2
    assert result.grace_available is True
    with SessionLocal() as db:
        user = db.get(User, user_id)
        assert user.streak_grace_used_month is None  # grace not burned on a broken streak


def test_fitness_endpoint_exposes_grace_fields():
    user_id, h = _register()
    today = datetime.now(timezone.utc).date()
    with SessionLocal() as db:
        _seed(db, user_id, today)
    body = client.get("/fitness/me", headers=h).json()
    assert "grace_available" in body["streak"]
    assert "grace_used_month" in body["streak"]
