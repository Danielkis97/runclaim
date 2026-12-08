from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest

from app.db.base import Base
from app.db.models import ZoneCellModel, now_utc
from app.db.session import SessionLocal, engine
from app.services.point_production import MAX_PRODUCTION_SECONDS, MIN_PRODUCTION_SECONDS, award_hold_production


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _make_user(db, user_id: str = "test-user") -> None:
    from app.db.models import User
    user = User(
        id=user_id,
        email=f"{user_id}@example.com",
        username=user_id,
        password_hash="x",
    )
    db.add(user)
    db.flush()


def test_hold_production_capped_at_24h():
    """A cell held for 3 days with last_scored_at=None must award at most 24h
    worth of points, not 72h — preventing unbounded retro grants."""
    user_id = "test-user"
    now = datetime.now(timezone.utc)
    captured_3d_ago = now - timedelta(days=3)

    with SessionLocal() as db:
        _make_user(db, user_id)
        cell = ZoneCellModel(
            h3_cell_id="8a2a1072b59ffff",
            owner_user_id=user_id,
            status="owned",
            base_value=1.0,
            current_multiplier=1.0,
            captured_at=captured_3d_ago,
            last_scored_at=None,  # never scored before
            updated_at=now,
        )
        db.add(cell)
        db.commit()

        points_awarded = award_hold_production(db, user_id, now=now)

    # 72h uncapped would yield 72 points at base_value=1.0, multiplier=1.0.
    # 24h cap should yield exactly 24 points.
    uncapped_points = int((3 * 24) * 1.0 * 1.0)  # 72
    capped_points = int((MAX_PRODUCTION_SECONDS / 3600) * 1.0 * 1.0)  # 24

    assert points_awarded > 0, "must award some points"
    assert points_awarded <= capped_points, (
        f"awarded {points_awarded} but cap is {capped_points} (uncapped would be {uncapped_points})"
    )
    assert points_awarded < uncapped_points, "must be less than uncapped 72h production"


def test_hold_production_normal_interval_unchanged():
    """A cell held for 1 hour (within 24h cap) must produce the expected points."""
    user_id = "test-user"
    now = datetime.now(timezone.utc)
    captured_1h_ago = now - timedelta(hours=1)

    with SessionLocal() as db:
        _make_user(db, user_id)
        cell = ZoneCellModel(
            h3_cell_id="8a2a1072b59ffff",
            owner_user_id=user_id,
            status="owned",
            base_value=2.0,
            current_multiplier=1.0,
            captured_at=captured_1h_ago,
            last_scored_at=None,
            updated_at=now,
        )
        db.add(cell)
        db.commit()

        points_awarded = award_hold_production(db, user_id, now=now)

    # 1h * base_value=2.0 * multiplier=1.0 = 2 points
    assert points_awarded == int(1 * 2.0 * 1.0)


def test_sub_point_hold_does_not_reset_the_clock():
    """Regression: a cell held 15-59 min produces <1 point, which int() floors
    to 0. The old code then reset last_scored_at to now, wiping the accrued
    window on every leaderboard load so the user could NEVER cross 1 point.
    Now the clock is left untouched, so the time keeps accruing and eventually
    pays out."""
    user_id = "test-user"
    now = datetime.now(timezone.utc)
    captured_30m_ago = now - timedelta(minutes=30)

    with SessionLocal() as db:
        _make_user(db, user_id)
        cell = ZoneCellModel(
            h3_cell_id="8a2a1072b59ffff",
            owner_user_id=user_id,
            status="owned",
            base_value=1.0,
            current_multiplier=1.0,
            captured_at=captured_30m_ago,
            last_scored_at=None,
            updated_at=now,
        )
        db.add(cell)
        db.commit()

        # 0.5h * 1.0 * 1.0 = 0.5 -> int() = 0 points this run.
        first = award_hold_production(db, user_id, now=now)
        assert first == 0, "sub-hour hold mints no whole point yet"

        # Crucially the clock was NOT reset — 30 min later (60 min total held)
        # the accrued window finally produces a whole point.
        later = now + timedelta(minutes=30)
        second = award_hold_production(db, user_id, now=later)
        assert second >= 1, "accrued held time must eventually pay out, not be wiped each run"


def test_award_advances_clock_only_by_paid_time_carrying_remainder():
    """A 90-min hold pays 1 whole point but must not discard the leftover 30
    min — last_scored_at advances by the paid hour, so the remainder carries
    into the next run instead of being silently dropped to now."""
    user_id = "test-user"
    now = datetime.now(timezone.utc)
    captured_90m_ago = now - timedelta(minutes=90)

    with SessionLocal() as db:
        _make_user(db, user_id)
        cell = ZoneCellModel(
            h3_cell_id="8a2a1072b59ffff",
            owner_user_id=user_id,
            status="owned",
            base_value=1.0,
            current_multiplier=1.0,
            captured_at=captured_90m_ago,
            last_scored_at=None,
            updated_at=now,
        )
        db.add(cell)
        db.commit()

        awarded = award_hold_production(db, user_id, now=now)
        assert awarded == 1  # 1.5h * 1.0 -> int() = 1

        refreshed = db.query(ZoneCellModel).filter(ZoneCellModel.h3_cell_id == "8a2a1072b59ffff").one()
        scored = refreshed.last_scored_at
        if scored.tzinfo is None:
            scored = scored.replace(tzinfo=timezone.utc)
        # Clock advanced by ~1h (the paid time), NOT all the way to now, so the
        # leftover ~30 min is preserved for the next scoring run.
        assert scored < now - timedelta(minutes=20)
