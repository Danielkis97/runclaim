from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pytest

from app.services.region_battle import month_label, month_window, month_window_for_label


def test_month_label():
    assert month_label(datetime(2026, 5, 17, 12, tzinfo=timezone.utc)) == "2026-05"
    assert month_label(datetime(2025, 12, 1, tzinfo=timezone.utc)) == "2025-12"


def test_month_window_for_label():
    start, end = month_window_for_label("2026-05")
    assert start == datetime(2026, 5, 1, tzinfo=timezone.utc)
    assert end == datetime(2026, 6, 1, tzinfo=timezone.utc)
    # December rolls into next year
    start, end = month_window_for_label("2025-12")
    assert start == datetime(2025, 12, 1, tzinfo=timezone.utc)
    assert end == datetime(2026, 1, 1, tzinfo=timezone.utc)


def test_month_window_for_label_invalid():
    for bad in ("", "2026-13", "2026-00", "26-5", "2026/05", "nope"):
        with pytest.raises(ValueError):
            month_window_for_label(bad)


def test_month_window_current_and_last():
    now = datetime(2026, 1, 15, 9, tzinfo=timezone.utc)
    assert month_window(now, "current") == (datetime(2026, 1, 1, tzinfo=timezone.utc), datetime(2026, 2, 1, tzinfo=timezone.utc))
    # review #10: last in January 2026 -> December 2025 (cross-year)
    assert month_window(now, "last") == (datetime(2025, 12, 1, tzinfo=timezone.utc), datetime(2026, 1, 1, tzinfo=timezone.utc))


def test_month_window_naive_now():
    # naive datetime is treated as UTC (mirrors iso_week_window)
    assert month_window(datetime(2026, 5, 10), "current")[0] == datetime(2026, 5, 1, tzinfo=timezone.utc)


# ---------------------------------------------------------------------------
# Task 2: compute_monthly_recap + _month_metrics + deltas + prestige
# ---------------------------------------------------------------------------

from app.db.session import SessionLocal, engine
from app.db.base import Base
from app.db.models import Activity, CaptureEventModel, LeaderboardEntryModel, SeasonAward, SeasonModel, User
from app.services.monthly_recap import compute_monthly_recap


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db():
    with SessionLocal() as s:
        yield s


def _mk_monthly(db, year, month, status="active"):
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    end = datetime(year + (month == 12), 1 if month == 12 else month + 1, 1, tzinfo=timezone.utc)
    s = SeasonModel(name=f"Month {year}-{month:02d}", type="monthly", starts_at=start, ends_at=end, status=status)
    db.add(s)
    db.flush()
    return s


def _activity(db, user_id, when, distance_m=2000.0):
    """Seed an Activity with all required non-null columns (verified against db/models.py)."""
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


def test_compute_monthly_recap_core(db):
    user = User(id="u1", username="u1", region_code=None)
    db.add(user)
    s = _mk_monthly(db, 2026, 5)
    start, end = datetime(2026, 5, 1, tzinfo=timezone.utc), datetime(2026, 6, 1, tzinfo=timezone.utc)
    db.add(LeaderboardEntryModel(season_id=s.id, user_id="u1", leaderboard_type="overall", points_total=99, rank=3))
    # prestige sourced strictly from SeasonAward (rank here intentionally != live rank above)
    db.add(SeasonAward(user_id="u1", season_id=s.id, season_name=s.name, leaderboard_type="overall", rank=1, tier="champion", points_snapshot=99))
    db.flush()
    r = compute_monthly_recap(db, user, start, end, is_final=True)
    assert r["month_label"] == "2026-05" and r["is_final"] is True
    assert r["leaderboard_rank"] == 3
    assert r["prestige"] == [{"leaderboard_type": "overall", "rank": 1, "tier": "champion", "points_snapshot": 99}]
    assert r["deltas"] is None  # no prior-month activity


def test_compute_monthly_recap_no_season_no_prestige(db):
    """When no season exists, prestige is empty and leaderboard_rank is None."""
    user = User(id="u1", username="u1", region_code=None)
    db.add(user)
    db.flush()
    start, end = datetime(2026, 5, 1, tzinfo=timezone.utc), datetime(2026, 6, 1, tzinfo=timezone.utc)
    r = compute_monthly_recap(db, user, start, end, is_final=True)
    assert r["month_label"] == "2026-05"
    assert r["prestige"] == []
    assert r["leaderboard_rank"] is None
    assert r["deltas"] is None
    assert r["active"] is False


def test_compute_monthly_recap_deltas(db):
    user = User(id="u1", username="u1", region_code=None)
    db.add(user)
    prev = _mk_monthly(db, 2026, 4)
    cur = _mk_monthly(db, 2026, 5)

    # Prior month: rank 8, distance 2000m, 2 captures
    prev_start = datetime(2026, 4, 1, tzinfo=timezone.utc)
    prev_act = _activity(db, "u1", prev_start + timedelta(days=1), distance_m=2000.0)
    db.flush()
    _captures(db, "u1", prev_act.id, 2, "neutral")
    db.add(LeaderboardEntryModel(season_id=prev.id, user_id="u1", leaderboard_type="overall", points_total=50, rank=8))

    # Current month: rank 3, distance 3000m, 5 captures
    cur_start = datetime(2026, 5, 1, tzinfo=timezone.utc)
    cur_act = _activity(db, "u1", cur_start + timedelta(days=1), distance_m=3000.0)
    db.flush()
    _captures(db, "u1", cur_act.id, 5, "neutral")
    db.add(LeaderboardEntryModel(season_id=cur.id, user_id="u1", leaderboard_type="overall", points_total=99, rank=3))

    db.flush()

    start, end = month_window_for_label("2026-05")
    r = compute_monthly_recap(db, user, start, end, is_final=True)
    assert r["deltas"] is not None
    assert r["deltas"]["rank_delta"] == 5            # 8 - 3, positive = improved
    assert r["deltas"]["distance_delta_m"] == 1000.0
    assert r["deltas"]["distance_delta_pct"] == 50.0  # prior 2000m >= 1000m floor
    assert r["deltas"]["captures_delta"] == 3


def test_compute_monthly_recap_delta_pct_floor(db):
    """Prior distance < 1000m -> pct is None, absolute still present."""
    user = User(id="u1", username="u1", region_code=None)
    db.add(user)
    prev = _mk_monthly(db, 2026, 4)
    cur = _mk_monthly(db, 2026, 5)

    # Prior month: distance 500m (below floor)
    prev_start = datetime(2026, 4, 1, tzinfo=timezone.utc)
    prev_act = _activity(db, "u1", prev_start + timedelta(days=1), distance_m=500.0)
    db.flush()
    db.add(LeaderboardEntryModel(season_id=prev.id, user_id="u1", leaderboard_type="overall", points_total=10, rank=5))

    # Current month: distance 1500m
    cur_start = datetime(2026, 5, 1, tzinfo=timezone.utc)
    cur_act = _activity(db, "u1", cur_start + timedelta(days=1), distance_m=1500.0)
    db.flush()
    db.add(LeaderboardEntryModel(season_id=cur.id, user_id="u1", leaderboard_type="overall", points_total=50, rank=3))

    db.flush()

    start, end = month_window_for_label("2026-05")
    r = compute_monthly_recap(db, user, start, end, is_final=True)
    assert r["deltas"] is not None
    assert r["deltas"]["distance_delta_m"] == 1000.0
    assert r["deltas"]["distance_delta_pct"] is None   # prior < 1000m floor


def test_compute_monthly_recap_deltas_null_when_prior_inactive(db):
    """Current active, prior month exists but user had no activity -> deltas is None."""
    user = User(id="u1", username="u1", region_code=None)
    db.add(user)
    # Prior month season exists but NO activities for user
    _mk_monthly(db, 2026, 4)
    cur = _mk_monthly(db, 2026, 5)

    # Current month: has activity
    cur_start = datetime(2026, 5, 1, tzinfo=timezone.utc)
    cur_act = _activity(db, "u1", cur_start + timedelta(days=1), distance_m=2000.0)
    db.flush()
    db.add(LeaderboardEntryModel(season_id=cur.id, user_id="u1", leaderboard_type="overall", points_total=50, rank=3))

    db.flush()

    start, end = month_window_for_label("2026-05")
    r = compute_monthly_recap(db, user, start, end, is_final=True)
    assert r["active"] is True
    assert r["deltas"] is None  # no prior activity


# ---------------------------------------------------------------------------
# Task 3: push category + run_monthly_recap (settled-gate + exactly-once)
# ---------------------------------------------------------------------------

import os
from app.db.models import NotificationLog, PushToken
from app.services.monthly_recap import run_monthly_recap, _monthly_recap_push_copy, MonthlyRecapRunResult


def _with_token(db, user_id):
    """Add a User + PushToken (mirrors test_weekly_recap + test_season_settlement helper)."""
    db.add(User(id=user_id, username=user_id, region_code=None))
    db.add(PushToken(user_id=user_id, expo_token=f"ExpoTok[{user_id}]", platform="ios"))
    db.flush()


def _season_result_log(db, user_id, season_id):
    """Mimic what settlement writes — so monthly_recap treats the user as already covered."""
    from app.services.push import send_to_user
    return send_to_user(
        db, user_id, "x", "y",
        data={"deeplink": "monthly_recap", "season_id": season_id},
        category="season_result",
        dedup_key=f"{user_id}:season_result:{season_id}",
    )


def test_run_settled_gate_pending(db):
    """When the season exists but is NOT settled, return settlement_pending=True and no pushes."""
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 6, 30, tzinfo=timezone.utc)
    _mk_monthly(db, 2026, 5, status="active")  # NOT settled
    # seed an active user so we would otherwise push
    _with_token(db, "u1")
    db.add(_activity(db, "u1", datetime(2026, 5, 15, tzinfo=timezone.utc)))
    db.flush()
    r = run_monthly_recap(db, now=now)
    assert r.settlement_pending is True
    assert r.pushes_sent == 0 and r.active_users == 0
    assert db.query(NotificationLog).filter_by(category="monthly_recap").count() == 0


def test_run_missing_season(db):
    """No May monthly season at all -> nothing to recap."""
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 6, 30, tzinfo=timezone.utc)
    r = run_monthly_recap(db, now=now)
    assert r.settlement_pending is False and r.pushes_sent == 0


def test_run_non_awardee_gets_push(db):
    """Active user without a season_result notification gets a monthly_recap push."""
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 6, 30, tzinfo=timezone.utc)
    s = _mk_monthly(db, 2026, 5, status="settled")
    _with_token(db, "u1")
    db.add(_activity(db, "u1", datetime(2026, 5, 15, tzinfo=timezone.utc)))
    db.flush()
    r = run_monthly_recap(db, now=now)
    assert r.pushes_sent == 1 and r.season_result_covered == 0
    assert db.query(NotificationLog).filter_by(user_id="u1", category="monthly_recap").count() == 1


def test_run_awardee_covered_no_push(db):
    """User who already received a season_result notification is NOT pushed monthly_recap."""
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 6, 30, tzinfo=timezone.utc)
    s = _mk_monthly(db, 2026, 5, status="settled")
    _with_token(db, "u1")
    db.add(_activity(db, "u1", datetime(2026, 5, 15, tzinfo=timezone.utc)))
    db.flush()
    _season_result_log(db, "u1", s.id)  # season_result already reached them
    r = run_monthly_recap(db, now=now)
    assert r.season_result_covered == 1 and r.pushes_sent == 0
    assert db.query(NotificationLog).filter_by(user_id="u1", category="monthly_recap").count() == 0


def test_run_muted_season_result_awardee_still_gets_monthly(db):
    """Awardee who muted season_result (no season_result log) must get monthly_recap push."""
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 6, 30, tzinfo=timezone.utc)
    s = _mk_monthly(db, 2026, 5, status="settled")
    # user muted season_result -> NO season_result log was written -> must get monthly_recap
    db.add(User(id="u1", username="u1", region_code=None, muted_push_categories="season_result"))
    db.add(PushToken(user_id="u1", expo_token="ExpoTok[u1]", platform="ios"))
    db.add(_activity(db, "u1", datetime(2026, 5, 15, tzinfo=timezone.utc)))
    db.flush()
    r = run_monthly_recap(db, now=now)
    assert r.pushes_sent == 1
    assert db.query(NotificationLog).filter_by(user_id="u1", category="monthly_recap").count() == 1


def test_run_idempotent_already_sent(db):
    """Running run_monthly_recap twice only sends the push once."""
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 6, 30, tzinfo=timezone.utc)
    s = _mk_monthly(db, 2026, 5, status="settled")
    _with_token(db, "u1")
    db.add(_activity(db, "u1", datetime(2026, 5, 15, tzinfo=timezone.utc)))
    db.flush()
    run_monthly_recap(db, now=now)
    r2 = run_monthly_recap(db, now=now)
    assert r2.already_sent == 1 and r2.pushes_sent == 0
    assert db.query(NotificationLog).filter_by(user_id="u1", category="monthly_recap").count() == 1


def test_run_inactive_user_no_push(db):
    """User has a PushToken but no Activity in the month → active_users stays 0 and no push is sent."""
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 6, 30, tzinfo=timezone.utc)
    _mk_monthly(db, 2026, 5, status="settled")
    _with_token(db, "u1")  # has token, but NO activity seeded
    db.flush()
    r = run_monthly_recap(db, now=now)
    assert r.active_users == 0
    assert r.pushes_sent == 0
    assert db.query(NotificationLog).filter_by(category="monthly_recap").count() == 0


def test_run_no_token_user_skipped(db):
    """A user who exists in the DB but holds no PushToken is never visited by the candidate_ids loop."""
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 6, 30, tzinfo=timezone.utc)
    _mk_monthly(db, 2026, 5, status="settled")
    # seed user + activity — but deliberately omit PushToken
    db.add(User(id="u_no_token", username="u_no_token", region_code=None))
    db.add(_activity(db, "u_no_token", datetime(2026, 5, 15, tzinfo=timezone.utc)))
    db.flush()
    r = run_monthly_recap(db, now=now)
    assert r.users_examined == 0  # candidate_ids is built from PushToken rows only
    assert r.pushes_sent == 0
    assert db.query(NotificationLog).filter_by(category="monthly_recap").count() == 0


def test_run_monthly_recap_muted_no_push(db):
    """User has muted 'monthly_recap', is active, has a token, but has no season_result log →
    send_to_user returns 0; pushes_sent stays 0 and no NotificationLog row with category='monthly_recap'."""
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 6, 30, tzinfo=timezone.utc)
    _mk_monthly(db, 2026, 5, status="settled")
    db.add(User(id="u_muted", username="u_muted", region_code=None, muted_push_categories="monthly_recap"))
    db.add(PushToken(user_id="u_muted", expo_token="ExpoTok[u_muted]", platform="ios"))
    db.add(_activity(db, "u_muted", datetime(2026, 5, 15, tzinfo=timezone.utc)))
    db.flush()
    r = run_monthly_recap(db, now=now)
    assert r.pushes_sent == 0
    assert db.query(NotificationLog).filter_by(user_id="u_muted", category="monthly_recap").count() == 0


def test_run_counters_mixed_seed(db):
    """Seed one awardee-covered, one non-awardee-active, one inactive, one idempotent-already-sent.
    Assert every counter field simultaneously."""
    os.environ["PUSH_BACKEND"] = "console"
    now = datetime(2026, 6, 1, 6, 30, tzinfo=timezone.utc)
    s = _mk_monthly(db, 2026, 5, status="settled")

    # u_covered: active, already received season_result → season_result_covered
    _with_token(db, "u_covered")
    db.add(_activity(db, "u_covered", datetime(2026, 5, 15, tzinfo=timezone.utc)))
    db.flush()
    _season_result_log(db, "u_covered", s.id)

    # u_active: active, no season_result → gets push → pushes_sent
    _with_token(db, "u_active")
    db.add(_activity(db, "u_active", datetime(2026, 5, 10, tzinfo=timezone.utc)))
    db.flush()

    # u_inactive: has token but no activity → skipped silently (not counted in active_users)
    _with_token(db, "u_inactive")
    # NO activity seeded

    # u_already: active, run recap once to pre-send, then run again → already_sent
    _with_token(db, "u_already")
    db.add(_activity(db, "u_already", datetime(2026, 5, 5, tzinfo=timezone.utc)))
    db.flush()
    run_monthly_recap(db, now=now)  # first run — sends to u_active + u_already

    r = run_monthly_recap(db, now=now)  # second run — u_active + u_already already_sent
    # u_covered: active=True but season_result_covered → season_result_covered += 1
    # u_active: active=True, already_sent (sent in first run) → already_sent += 1
    # u_inactive: active=False (no activity) → not counted in active_users
    # u_already: active=True, already_sent (sent in first run) → already_sent += 1
    assert r.season_result_covered == 1
    assert r.already_sent == 2       # u_active + u_already both sent in first run
    assert r.pushes_sent == 0
    assert r.active_users == 1       # only u_covered reaches active check in 2nd run (u_active + u_already hit already_sent first)
    assert r.users_examined == 4     # all four token holders examined


def test_monthly_recap_push_copy_basic():
    """Basic copy: no rank, no captures, no region — falls back to default body."""
    recap = {
        "leaderboard_rank": None, "captures": 0, "distance_m": 0.0,
        "run_count": 0, "streak_days": 0, "bundesland": None,
    }
    title, body = _monthly_recap_push_copy(recap)
    assert title == "Dein Monat bei RunClaim 🏁"
    assert body == "Schau dir deinen Monat an."


def test_monthly_recap_push_copy_rank_one():
    """Rank 1 triggers the gold-title copy."""
    recap = {
        "leaderboard_rank": 1, "captures": 5, "distance_m": 10000.0,
        "run_count": 4, "streak_days": 10, "bundesland": None,
    }
    title, body = _monthly_recap_push_copy(recap)
    assert title == "🥇 Platz 1 im Monat!"


# ---------------------------------------------------------------------------
# Task 5: POST /internal/run-monthly-recap cron endpoint
# ---------------------------------------------------------------------------

from fastapi.testclient import TestClient
from app.main import app

_client = TestClient(app)


def test_run_monthly_recap_endpoint_requires_token(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_TOKEN", "secret")
    assert _client.post("/internal/run-monthly-recap").status_code == 403
    assert _client.post("/internal/run-monthly-recap", headers={"X-Internal-Token": "wrong"}).status_code == 403
    monkeypatch.delenv("INTERNAL_API_TOKEN", raising=False)
    assert _client.post("/internal/run-monthly-recap", headers={"X-Internal-Token": "x"}).status_code == 503


def test_run_monthly_recap_endpoint_runs(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_TOKEN", "test-token")
    monkeypatch.setenv("PUSH_BACKEND", "console")
    resp = _client.post("/internal/run-monthly-recap", headers={"X-Internal-Token": "test-token"})
    assert resp.status_code == 200
    assert set(resp.json()) == {"users_examined", "active_users", "pushes_sent", "season_result_covered", "already_sent", "settlement_pending"}


# ---------------------------------------------------------------------------
# Task 6: GET /stats/monthly-recap
# ---------------------------------------------------------------------------


def _register_user(email="mr@x.com", username="mruser"):
    """Register a user via the auth endpoint and return (user_id, auth_headers)."""
    body = _client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def test_monthly_recap_endpoint_aliases():
    import os
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    _, h = _register_user(email="mr@x.com", username="mruser")
    for m in ("current", "last", "2026-05"):
        resp = _client.get(f"/stats/monthly-recap?month={m}", headers=h)
        assert resp.status_code == 200
        body = resp.json()
        assert "prestige" in body and "deltas" in body and "month_label" in body
    # current is in-progress (is_final must be False)
    assert _client.get("/stats/monthly-recap?month=current", headers=h).json()["is_final"] is False
    # last is the closed month (is_final must be True)
    assert _client.get("/stats/monthly-recap?month=last", headers=h).json()["is_final"] is True
    # malformed month label -> 400
    assert _client.get("/stats/monthly-recap?month=2026-13", headers=h).status_code == 400
    # no auth -> 401
    assert _client.get("/stats/monthly-recap").status_code == 401
