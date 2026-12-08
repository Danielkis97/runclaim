from __future__ import annotations

import os
from datetime import datetime, timezone

import pytest

from app.db.base import Base
from app.db.models import RegionAward, SeasonAward, SeasonModel, User
from app.db.session import SessionLocal, engine
from app.services.achievements import list_for_user, unlocked_keys


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _mk_user(db, uid="u1"):
    db.add(User(id=uid, username=uid)); db.flush()


def _region_award(db, uid, year, month, region="DE-BY", name="Bayern"):
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    db.add(RegionAward(user_id=uid, period_label=f"{year}-{month:02d}", period_start=start,
                       region_code=region, region_name=name, rank=1, tier="champion",
                       score_snapshot=2.0, members_count=3))
    db.flush()


def test_bundesland_held(db_unused=None):
    with SessionLocal() as db:
        _mk_user(db)
        assert "bundesland_held" not in unlocked_keys(db, "u1")
        _region_award(db, "u1", 2026, 5)
        db.commit()
        assert "bundesland_held" in unlocked_keys(db, "u1")


def test_bundesland_collector_and_progress(db_unused=None):
    with SessionLocal() as db:
        _mk_user(db)
        _region_award(db, "u1", 2026, 4)
        _region_award(db, "u1", 2026, 5)  # 2 -> locked, progress 2/3
        db.commit()
        assert "bundesland_collector" not in unlocked_keys(db, "u1")
        items = {it["key"]: it for it in list_for_user(db, "u1")}
        assert items["bundesland_collector"]["progress"] == {"current": 2, "target": 3}
    with SessionLocal() as db:
        _mk_user(db, "u2")
        for mo in (3, 4, 5, 6, 7):  # 5 -> unlocked, progress clamps at 3/3
            _region_award(db, "u2", 2026, mo)
        db.commit()
        assert "bundesland_collector" in unlocked_keys(db, "u2")
        items = {it["key"]: it for it in list_for_user(db, "u2")}
        assert items["bundesland_collector"]["progress"] == {"current": 3, "target": 3}
        assert items["bundesland_held"]["category"] == "prestige"
        assert items["bundesland_held"]["progress"] is None   # boolean badge


def _mk_season(db, year, month):
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    end = datetime(year + (month == 12), 1 if month == 12 else month + 1, 1, tzinfo=timezone.utc)
    s = SeasonModel(name=f"Month {year}-{month:02d}", type="monthly", starts_at=start, ends_at=end, status="settled")
    db.add(s); db.flush()
    return s


def test_bundesland_dynasty_consecutive(db_unused=None):
    with SessionLocal() as db:
        _mk_user(db)
        for mo in (3, 4, 5):
            _region_award(db, "u1", 2026, mo)
        db.commit()
        assert "bundesland_dynasty" in unlocked_keys(db, "u1")
    with SessionLocal() as db:
        _mk_user(db, "u2")
        for mo in (3, 5):  # gap
            _region_award(db, "u2", 2026, mo)
        db.commit()
        assert "bundesland_dynasty" not in unlocked_keys(db, "u2")
    with SessionLocal() as db:
        _mk_user(db, "u3")  # cross-year Dec/Jan/Feb
        _region_award(db, "u3", 2025, 12)
        _region_award(db, "u3", 2026, 1)
        _region_award(db, "u3", 2026, 2)
        db.commit()
        assert "bundesland_dynasty" in unlocked_keys(db, "u3")
    with SessionLocal() as db:
        _mk_user(db, "u4"); _region_award(db, "u4", 2026, 5)  # single month
        db.commit()
        assert "bundesland_dynasty" not in unlocked_keys(db, "u4")


def test_list_for_user_has_all_three_prestige(db_unused=None):
    with SessionLocal() as db:
        _mk_user(db)
        _region_award(db, "u1", 2026, 5)
        db.commit()
        items = {it["key"]: it for it in list_for_user(db, "u1")}
        for k in ("bundesland_held", "bundesland_collector", "bundesland_dynasty"):
            assert items[k]["category"] == "prestige"
        assert items["bundesland_collector"]["progress"] is not None
        assert items["bundesland_dynasty"]["progress"] is None  # boolean


def test_prestige_systems_independent_both_ways(db_unused=None):
    # only RegionAwards -> no SeasonAward-based badge
    with SessionLocal() as db:
        _mk_user(db, "r")
        _region_award(db, "r", 2026, 5)
        db.commit()
        keys = unlocked_keys(db, "r")
        assert "bundesland_held" in keys
        assert "monthly_champion" not in keys and "first_title" not in keys
    # only SeasonAwards -> no Bundesland badge
    with SessionLocal() as db:
        _mk_user(db, "s")
        season = _mk_season(db, 2026, 5)
        db.add(SeasonAward(user_id="s", season_id=season.id, season_name=season.name,
                           leaderboard_type="overall", rank=1, tier="champion", points_snapshot=10))
        db.commit()
        keys = unlocked_keys(db, "s")
        assert "monthly_champion" in keys
        assert "bundesland_held" not in keys
