from __future__ import annotations

import pytest
from sqlalchemy.exc import IntegrityError

from app.db.base import Base
from app.db.models import LeaderboardEntryModel, SeasonAward, SeasonModel
from app.db.session import SessionLocal, engine
from app.services.season_settlement import _tier, settle_season


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


def _mk_season(db, name="Month 2026-05", status="active"):
    from datetime import datetime, timezone
    s = SeasonModel(name=name, type="monthly",
                    starts_at=datetime(2026, 5, 1, tzinfo=timezone.utc),
                    ends_at=datetime(2026, 6, 1, tzinfo=timezone.utc), status=status)
    db.add(s)
    db.flush()
    return s


def test_season_award_unique_per_user_season_board():
    with SessionLocal() as db:
        s = _mk_season(db)
        db.add(SeasonAward(user_id="u1", season_id=s.id, season_name=s.name,
                           leaderboard_type="overall", rank=1, tier="champion", points_snapshot=100))
        db.flush()
        db.add(SeasonAward(user_id="u1", season_id=s.id, season_name=s.name,
                           leaderboard_type="overall", rank=2, tier="podium", points_snapshot=50))
        with pytest.raises(IntegrityError):
            db.flush()


# ---------------------------------------------------------------------------
# Task 2: _tier + settle_season
# ---------------------------------------------------------------------------

def _seed_board(db, season, board, n, base_points=100):
    # n ranked users on `board`, rank 1..n, descending points.
    for i in range(1, n + 1):
        db.add(LeaderboardEntryModel(season_id=season.id, user_id=f"{board}-u{i}",
                                     leaderboard_type=board, points_total=base_points - i, rank=i))
    db.flush()


def test_tier_mapping():
    assert _tier(1) == "champion"
    assert _tier(2) == "podium" and _tier(3) == "podium"
    assert _tier(4) == "top10" and _tier(10) == "top10"


def test_settle_season_top10_per_board_and_tiers(db):
    s = _mk_season(db)
    for board in ("overall", "walking", "running"):
        _seed_board(db, s, board, 12)  # >10 ranked
    written = settle_season(db, s)
    assert written == 30  # 10 per board x 3 boards
    assert s.status == "settled"
    awards = db.query(SeasonAward).filter_by(season_id=s.id).all()
    assert len(awards) == 30
    champ = next(a for a in awards if a.leaderboard_type == "overall" and a.rank == 1)
    assert champ.tier == "champion" and champ.points_snapshot == 99 and champ.season_name == s.name
    assert all(a.rank <= 10 for a in awards)


def test_settle_season_thin_board(db):
    s = _mk_season(db)
    _seed_board(db, s, "overall", 3)  # only 3 ranked
    assert settle_season(db, s) == 3


def test_settle_season_idempotent_rerun(db):
    s = _mk_season(db)
    _seed_board(db, s, "overall", 5)
    assert settle_season(db, s) == 5
    db.commit()
    assert settle_season(db, s) == 0  # status=="settled" fast-path
    assert db.query(SeasonAward).filter_by(season_id=s.id).count() == 5


def test_settle_season_atomic_rollback_on_flush_error(db, monkeypatch):
    # review #1: if the award flush fails, NOTHING is durable — no award rows and
    # the season stays unsettled, so a later run retries cleanly. The status flip
    # only happens after the awards flush, so a failure can never leave "settled"
    # pointing at a partial snapshot.
    s = _mk_season(db)            # committed below so a rollback can't erase it
    _seed_board(db, s, "overall", 4)
    db.commit()
    assert s.status == "active"

    real_flush = db.flush

    def boom(*args, **kwargs):
        raise RuntimeError("simulated flush failure")

    monkeypatch.setattr(db, "flush", boom)
    with pytest.raises(RuntimeError):
        settle_season(db, s)
    monkeypatch.setattr(db, "flush", real_flush)  # restore before asserting
    db.rollback()

    assert db.query(SeasonAward).filter_by(season_id=s.id).count() == 0
    db.refresh(s)
    assert s.status == "active"  # never flipped to "settled"


# ---------------------------------------------------------------------------
# Task 3: _award_push_copy + run_season_settlement + season_result category
# ---------------------------------------------------------------------------

import os
from datetime import datetime, timezone, timedelta
from app.db.models import NotificationLog, PushToken, User
from app.services.season_settlement import run_season_settlement, _award_push_copy, SeasonSettlementRunResult


def _mk_monthly(db, year, month, status="active"):
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    # compute next month
    if month == 12:
        end = datetime(year + 1, 1, 1, tzinfo=timezone.utc)
    else:
        end = datetime(year, month + 1, 1, tzinfo=timezone.utc)
    s = SeasonModel(name=f"Month {year}-{month:02d}", type="monthly",
                    starts_at=start, ends_at=end, status=status)
    db.add(s)
    db.flush()
    return s


def _with_token(db, user_id):
    """Add a User + PushToken for user_id (mirrors test_weekly_recap helper)."""
    db.add(User(id=user_id, username=user_id, region_code=None))
    db.add(PushToken(user_id=user_id, expo_token=f"ExpoTok[{user_id}]", platform="ios"))
    db.flush()


def test_award_push_copy_deterministic_order_and_title(db):
    s = _mk_season(db)
    # one user on all 3 boards: overall#1, walking#2, running#7
    aw = [
        SeasonAward(user_id="u1", season_id=s.id, season_name=s.name, leaderboard_type="overall", rank=1, tier="champion", points_snapshot=99),
        SeasonAward(user_id="u1", season_id=s.id, season_name=s.name, leaderboard_type="walking", rank=2, tier="podium", points_snapshot=88),
        SeasonAward(user_id="u1", season_id=s.id, season_name=s.name, leaderboard_type="running", rank=7, tier="top10", points_snapshot=40),
    ]
    title, body = _award_push_copy(aw)
    assert title == "🥇 Monats-Champion!"
    # primary sort: rank asc (1, 2, 7) -> overall #1, walking #2, running #7;
    # board_priority (overall<running<walking) is only the tie-break, unused here.
    assert body == "🥇 Gesamt #1 · 🏅 Gehen #2 · ⭐ Laufen #7"


def test_run_settles_closed_unsettled_only(db):
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 0, 5, tzinfo=timezone.utc)
    closed = _mk_monthly(db, 2026, 5)           # ends 2026-06-01 -> closed
    current = _mk_monthly(db, 2026, 6)          # ends 2026-07-01 -> open
    _seed_board(db, closed, "overall", 4)
    _seed_board(db, current, "overall", 4)
    r = run_season_settlement(db, now=now)
    assert r.seasons_settled == 1 and r.awards_created == 4
    assert closed.status == "settled" and current.status == "active"


def test_run_multiboard_single_aggregated_push(db):
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 0, 5, tzinfo=timezone.utc)
    s = _mk_monthly(db, 2026, 5)
    # u1 places on all three boards
    _with_token(db, "u1")
    db.add_all([
        LeaderboardEntryModel(season_id=s.id, user_id="u1", leaderboard_type="overall", points_total=99, rank=1),
        LeaderboardEntryModel(season_id=s.id, user_id="u1", leaderboard_type="walking", points_total=88, rank=2),
        LeaderboardEntryModel(season_id=s.id, user_id="u1", leaderboard_type="running", points_total=40, rank=7),
    ])
    db.flush()
    r = run_season_settlement(db, now=now)
    assert db.query(SeasonAward).filter_by(user_id="u1", season_id=s.id).count() == 3
    logs = db.query(NotificationLog).filter_by(user_id="u1", category="season_result").all()
    assert len(logs) == 1                       # exactly one aggregated push
    assert r.awardees_pushed == 1
    # core aggregated-push contract: title uses best tier, body uses deterministic order
    assert logs[0].title == "🥇 Monats-Champion!"
    assert logs[0].body == "🥇 Gesamt #1 · 🏅 Gehen #2 · ⭐ Laufen #7"
    import json
    data = json.loads(logs[0].data_json)
    assert data["deeplink"] == "monthly_recap"
    assert data["month"] == "2026-05"   # the settled season's month


def test_run_idempotent_no_second_push(db):
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 0, 5, tzinfo=timezone.utc)
    s = _mk_monthly(db, 2026, 5)
    _with_token(db, "u1")
    db.add(LeaderboardEntryModel(season_id=s.id, user_id="u1", leaderboard_type="overall", points_total=99, rank=1))
    db.flush()
    run_season_settlement(db, now=now)
    r2 = run_season_settlement(db, now=now)     # season now settled -> closed == []
    assert r2.seasons_settled == 0 and r2.awardees_pushed == 0
    assert db.query(NotificationLog).filter_by(user_id="u1", category="season_result").count() == 1


def test_run_muted_awardee_not_counted(db):
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 0, 5, tzinfo=timezone.utc)
    s = _mk_monthly(db, 2026, 5)
    # muted user - has token but has muted season_result
    db.add(User(id="muted1", username="muted1", region_code=None, muted_push_categories="season_result"))
    db.add(PushToken(user_id="muted1", expo_token="ExpoTok[muted1]", platform="ios"))
    db.add(LeaderboardEntryModel(season_id=s.id, user_id="muted1", leaderboard_type="overall", points_total=99, rank=1))
    db.flush()
    r = run_season_settlement(db, now=now)
    # award row IS written (the muting only suppresses the push)
    assert db.query(SeasonAward).filter_by(user_id="muted1", season_id=s.id).count() == 1
    # but no NotificationLog and awardees_pushed == 0
    assert db.query(NotificationLog).filter_by(user_id="muted1", category="season_result").count() == 0
    assert r.awardees_pushed == 0


# ---------------------------------------------------------------------------
# Task 4: POST /internal/run-season-settlement + deploy doc
# ---------------------------------------------------------------------------

from fastapi.testclient import TestClient
from app.main import app

_client = TestClient(app)


def test_run_season_settlement_endpoint_requires_token(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_TOKEN", "secret-xyz")
    # No token → 403
    resp = _client.post("/internal/run-season-settlement")
    assert resp.status_code == 403
    # Wrong token → 403
    resp = _client.post("/internal/run-season-settlement", headers={"X-Internal-Token": "wrong"})
    assert resp.status_code == 403
    # Unset env → 503 (fail-closed)
    monkeypatch.delenv("INTERNAL_API_TOKEN", raising=False)
    resp = _client.post("/internal/run-season-settlement", headers={"X-Internal-Token": "anything"})
    assert resp.status_code == 503


def test_run_season_settlement_endpoint_runs(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_TOKEN", "test-token")
    monkeypatch.setenv("PUSH_BACKEND", "console")
    resp = _client.post("/internal/run-season-settlement", headers={"X-Internal-Token": "test-token"})
    assert resp.status_code == 200
    body = resp.json()
    assert set(body) == {"seasons_settled", "awards_created", "awardees_pushed"}


# ---------------------------------------------------------------------------
# Task 5: GET /stats/season-awards + list_awards_for_user
# ---------------------------------------------------------------------------

import os as _os


def _register_user(email="awards@x.com", username="awardsuser"):
    """Register a user and return (user_id, auth_headers)."""
    body = _client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def test_list_awards_for_user_order_and_shape(db):
    from app.services.season_settlement import list_awards_for_user
    s1 = _mk_monthly(db, 2026, 4)
    s2 = _mk_monthly(db, 2026, 5)
    db.add_all([
        SeasonAward(user_id="u1", season_id=s1.id, season_name=s1.name,
                    leaderboard_type="overall", rank=1, tier="champion", points_snapshot=10),
        SeasonAward(user_id="u1", season_id=s2.id, season_name=s2.name,
                    leaderboard_type="running", rank=3, tier="podium", points_snapshot=20),
        SeasonAward(user_id="u2", season_id=s2.id, season_name=s2.name,
                    leaderboard_type="overall", rank=1, tier="champion", points_snapshot=30),
    ])
    db.commit()
    rows = list_awards_for_user(db, "u1")
    assert [r["season_id"] for r in rows] == [s2.id, s1.id]   # newest season first
    assert set(rows[0]) == {"season_id", "season_name", "leaderboard_type", "rank", "tier", "points_snapshot", "created_at"}
    assert rows[1]["tier"] == "champion" and rows[1]["points_snapshot"] == 10
    # offset/limit slice correctly against the stable order (newest first)
    assert [r["season_id"] for r in list_awards_for_user(db, "u1", limit=1, offset=0)] == [s2.id]
    assert [r["season_id"] for r in list_awards_for_user(db, "u1", limit=1, offset=1)] == [s1.id]
    assert list_awards_for_user(db, "u1", limit=50, offset=2) == []


def test_season_awards_endpoint():
    _os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    user_id, h = _register_user()
    # Seed an award for this user via direct DB insert
    from app.db.session import SessionLocal as _SL
    from app.db.models import SeasonModel as _SeasonModel
    from datetime import datetime, timezone as _tz
    with _SL() as db2:
        s = _SeasonModel(
            name="Month 2026-05", type="monthly",
            starts_at=datetime(2026, 5, 1, tzinfo=_tz.utc),
            ends_at=datetime(2026, 6, 1, tzinfo=_tz.utc), status="settled",
        )
        db2.add(s)
        db2.flush()
        db2.add(SeasonAward(
            user_id=user_id, season_id=s.id, season_name=s.name,
            leaderboard_type="overall", rank=1, tier="champion", points_snapshot=50,
        ))
        db2.commit()

    resp = _client.get("/stats/season-awards", headers=h)
    assert resp.status_code == 200
    body = resp.json()
    assert body["limit"] == 50 and body["offset"] == 0
    assert len(body["awards"]) == 1 and body["awards"][0]["tier"] == "champion"

    # out-of-range limit must be rejected by the validator (ge=1, le=100)
    assert _client.get("/stats/season-awards?limit=0", headers=h).status_code == 422
    assert _client.get("/stats/season-awards?limit=101", headers=h).status_code == 422

    # Unauthenticated request must be rejected
    assert _client.get("/stats/season-awards").status_code == 401


def test_season_awards_endpoint_empty_for_user_with_no_awards():
    _os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    _, h = _register_user(email="noawards@x.com", username="noawardsuser")
    resp = _client.get("/stats/season-awards", headers=h)
    assert resp.status_code == 200
    assert resp.json()["awards"] == []
