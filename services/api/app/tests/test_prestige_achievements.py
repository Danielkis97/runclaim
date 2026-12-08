from __future__ import annotations

import os
from datetime import datetime, timezone

import pytest

from app.db.base import Base
from app.db.models import SeasonAward, SeasonModel, User
from app.db.session import SessionLocal, engine
from app.services.achievements import TRIPLE_CROWN_BOARDS, _longest_consecutive_months, list_for_user, unlocked_keys


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def test_triple_crown_boards_constant():
    assert TRIPLE_CROWN_BOARDS == frozenset({"overall", "walking", "running"})


def test_longest_consecutive_months():
    assert _longest_consecutive_months(set()) == 0
    assert _longest_consecutive_months({(2026, 5)}) == 1
    assert _longest_consecutive_months({(2026, 3), (2026, 4), (2026, 5)}) == 3
    assert _longest_consecutive_months({(2026, 3), (2026, 5)}) == 1      # gap resets
    assert _longest_consecutive_months({(2025, 12), (2026, 1), (2026, 2)}) == 3  # cross-year
    assert _longest_consecutive_months({(2026, 5), (2026, 5)}) == 1      # dedup


# ---------------------------------------------------------------------------
# Task 2: _award_rows + first_title / monthly_champion / podium_regular /
#         prestige_collector  (badges + progress)
# ---------------------------------------------------------------------------

def _mk_season(db, year, month):
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    end = datetime(year + (month == 12), 1 if month == 12 else month + 1, 1, tzinfo=timezone.utc)
    s = SeasonModel(name=f"Month {year}-{month:02d}", type="monthly", starts_at=start, ends_at=end, status="settled")
    db.add(s); db.flush()
    return s


def _award(db, uid, season, board, rank, tier):
    db.add(SeasonAward(user_id=uid, season_id=season.id, season_name=season.name,
                       leaderboard_type=board, rank=rank, tier=tier, points_snapshot=10))


def _mk_user(db, uid="u1"):
    db.add(User(id=uid, username=uid, region_code=None)); db.flush()


def test_first_title_and_collector_and_champion(db_unused=None):
    with SessionLocal() as db:
        _mk_user(db)
        assert "first_title" not in unlocked_keys(db, "u1")
        s = _mk_season(db, 2026, 5)
        _award(db, "u1", s, "overall", 5, "top10")  # one top10 award
        db.commit()
        keys = unlocked_keys(db, "u1")
        assert "first_title" in keys
        assert "monthly_champion" not in keys          # top10 only
        assert "prestige_collector" not in keys        # 1 < 10


def test_monthly_champion(db_unused=None):
    with SessionLocal() as db:
        _mk_user(db)
        s = _mk_season(db, 2026, 5)
        _award(db, "u1", s, "overall", 1, "champion")
        db.commit()
        assert "monthly_champion" in unlocked_keys(db, "u1")


def test_podium_regular_award_based(db_unused=None):
    with SessionLocal() as db:
        _mk_user(db)
        # 3 top10 (not podium) -> locked
        for i, mo in enumerate((3, 4, 5)):
            _award(db, "u1", _mk_season(db, 2026, mo), "overall", 7, "top10")
        db.commit()
        assert "podium_regular" not in unlocked_keys(db, "u1")
    with SessionLocal() as db:
        _mk_user(db, "u2")
        s = _mk_season(db, 2026, 6)
        _award(db, "u2", s, "overall", 1, "champion")
        _award(db, "u2", s, "walking", 2, "podium")
        _award(db, "u2", s, "running", 3, "podium")  # 3 podium-or-better, same month -> unlock
        db.commit()
        keys = unlocked_keys(db, "u2")
        assert "podium_regular" in keys


def test_prestige_collector_progress(db_unused=None):
    with SessionLocal() as db:
        _mk_user(db)
        for i in range(9):  # 9 awards across boards/seasons; use distinct seasons to avoid the unique constraint
            ss = _mk_season(db, 2025, (i % 12) + 1)
            _award(db, "u1", ss, "overall", 5, "top10")
        db.commit()
        items = {it["key"]: it for it in list_for_user(db, "u1")}
        assert items["prestige_collector"]["unlocked"] is False
        assert items["prestige_collector"]["progress"] == {"current": 9, "target": 10}
        assert items["first_title"]["category"] == "prestige"
        assert items["first_title"]["progress"] is None  # boolean badge


# ---------------------------------------------------------------------------
# Task 3: triple_crown / hattrick / title_defender
# ---------------------------------------------------------------------------

def test_triple_crown_same_season_only(db_unused=None):
    with SessionLocal() as db:
        _mk_user(db)
        s = _mk_season(db, 2026, 5)
        _award(db, "u1", s, "overall", 7, "top10")
        _award(db, "u1", s, "walking", 8, "top10")
        _award(db, "u1", s, "running", 9, "top10")  # all 3 boards, one season, tier-independent
        db.commit()
        assert "triple_crown" in unlocked_keys(db, "u1")
    with SessionLocal() as db:
        _mk_user(db, "u2")
        # 3 boards spread across different seasons -> locked
        _award(db, "u2", _mk_season(db, 2026, 1), "overall", 1, "champion")
        _award(db, "u2", _mk_season(db, 2026, 2), "walking", 1, "champion")
        _award(db, "u2", _mk_season(db, 2026, 3), "running", 1, "champion")
        db.commit()
        assert "triple_crown" not in unlocked_keys(db, "u2")


def test_hattrick_consecutive_months(db_unused=None):
    with SessionLocal() as db:
        _mk_user(db)
        for mo in (3, 4, 5):
            _award(db, "u1", _mk_season(db, 2026, mo), "overall", 5, "top10")
        db.commit()
        assert "hattrick" in unlocked_keys(db, "u1")
    with SessionLocal() as db:
        _mk_user(db, "u2")
        for mo in (3, 5):  # gap
            _award(db, "u2", _mk_season(db, 2026, mo), "overall", 5, "top10")
        db.commit()
        assert "hattrick" not in unlocked_keys(db, "u2")
    with SessionLocal() as db:
        _mk_user(db, "u3")  # cross-year
        _award(db, "u3", _mk_season(db, 2025, 12), "overall", 5, "top10")
        _award(db, "u3", _mk_season(db, 2026, 1), "overall", 5, "top10")
        _award(db, "u3", _mk_season(db, 2026, 2), "overall", 5, "top10")
        db.commit()
        assert "hattrick" in unlocked_keys(db, "u3")


def test_title_defender_strict(db_unused=None):
    with SessionLocal() as db:
        _mk_user(db)  # champion same board 2 consecutive -> unlock
        _award(db, "u1", _mk_season(db, 2026, 4), "overall", 1, "champion")
        _award(db, "u1", _mk_season(db, 2026, 5), "overall", 1, "champion")
        db.commit()
        assert "title_defender" in unlocked_keys(db, "u1")
    with SessionLocal() as db:
        _mk_user(db, "u2")  # different boards -> locked
        _award(db, "u2", _mk_season(db, 2026, 4), "overall", 1, "champion")
        _award(db, "u2", _mk_season(db, 2026, 5), "running", 1, "champion")
        db.commit()
        assert "title_defender" not in unlocked_keys(db, "u2")
    with SessionLocal() as db:
        _mk_user(db, "u3")  # champion then podium next month -> streak broken
        _award(db, "u3", _mk_season(db, 2026, 4), "overall", 1, "champion")
        _award(db, "u3", _mk_season(db, 2026, 5), "overall", 2, "podium")
        db.commit()
        assert "title_defender" not in unlocked_keys(db, "u3")


def test_three_champions_one_month(db_unused=None):  # review #9
    with SessionLocal() as db:
        _mk_user(db)
        s = _mk_season(db, 2026, 5)
        _award(db, "u1", s, "overall", 1, "champion")
        _award(db, "u1", s, "walking", 1, "champion")
        _award(db, "u1", s, "running", 1, "champion")
        db.commit()
        keys = unlocked_keys(db, "u1")
        assert {"triple_crown", "monthly_champion", "first_title", "podium_regular"} <= keys
        assert "hattrick" not in keys        # one distinct month
        assert "title_defender" not in keys  # no second consecutive month
        items = {it["key"]: it for it in list_for_user(db, "u1")}
        assert items["prestige_collector"]["progress"]["current"] == 3
