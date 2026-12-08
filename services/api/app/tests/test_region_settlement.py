from __future__ import annotations

import os
from datetime import datetime, timezone

import pytest
from sqlalchemy.exc import IntegrityError

from app.db.base import Base
from app.db.models import Activity, CaptureEventModel, RegionAward, SeasonModel, User
from app.db.session import SessionLocal, engine
from app.services.region_battle import month_window_for_label
from app.services.region_settlement import (
    list_region_awards_for_user,
    run_region_settlement,
    settle_region_month,
)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def test_region_award_unique_per_user_period():
    start, _ = month_window_for_label("2026-05")
    with SessionLocal() as db:
        db.add(RegionAward(user_id="u1", period_label="2026-05", period_start=start,
                           region_code="DE-BY", region_name="Bayern", rank=1, tier="champion",
                           score_snapshot=1.5, members_count=3))
        db.flush()
        db.add(RegionAward(user_id="u1", period_label="2026-05", period_start=start,
                           region_code="DE-BY", region_name="Bayern", rank=1, tier="champion",
                           score_snapshot=1.5, members_count=3))
        with pytest.raises(IntegrityError):
            db.flush()


def _seed_capture(db, uid, region, n_captures, when):
    """A user in `region` with n counted captures whose Activity.created_at == when."""
    db.add(User(id=uid, username=uid, region_code=region))
    for i in range(n_captures):
        aid = f"{uid}-act-{i}"
        db.add(Activity(
            id=aid, user_id=uid, type="run", started_at=when, ended_at=when,
            duration_seconds=600, moving_duration_seconds=600, distance_m=2000,
            avg_speed_kmh=12, max_speed_kmh=15, avg_pace_sec_km=300, pause_ratio=0,
            gps_quality_score=0.9, anti_cheat_score=90, claim_integrity=0.5,
            is_valid_for_capture=True, analysis_status="valid_capture", region_code=region,
            created_at=when,
        ))
        db.add(CaptureEventModel(
            activity_id=aid, user_id=uid, h3_cell_id=f"{uid}-cell-{i}",
            new_owner_id=uid, capture_type="neutral", capture_score=50.0, points_awarded=10,
        ))
    db.flush()


def test_settle_region_month_champion_and_invariant():
    may = datetime(2026, 5, 15, tzinfo=timezone.utc)
    with SessionLocal() as db:
        # Region BY: 3 members, 6 captures total -> per-capita 2.0 (qualified champion)
        _seed_capture(db, "by1", "DE-BY", 2, may)
        _seed_capture(db, "by2", "DE-BY", 2, may)
        _seed_capture(db, "by3", "DE-BY", 2, may)
        # Region BE: 3 members, 3 captures -> per-capita 1.0 (qualified, loses)
        _seed_capture(db, "be1", "DE-BE", 1, may)
        _seed_capture(db, "be2", "DE-BE", 1, may)
        _seed_capture(db, "be3", "DE-BE", 1, may)
        db.commit()
        written = settle_region_month(db, "2026-05")
        db.commit()
        awards = db.query(RegionAward).filter_by(period_label="2026-05").all()
        assert written == 3
        assert {a.user_id for a in awards} == {"by1", "by2", "by3"}      # champion contributors only
        assert all(a.region_code == "DE-BY" and a.tier == "champion" for a in awards)
        # invariant: members_count == number of awarded contributors
        assert all(a.members_count == 3 for a in awards)
        assert all(a.period_start.replace(tzinfo=None) == datetime(2026, 5, 1) for a in awards)


def test_settle_contributors_only_and_one_per_user():
    may = datetime(2026, 5, 10, tzinfo=timezone.utc)
    with SessionLocal() as db:
        _seed_capture(db, "by1", "DE-BY", 5, may)   # many captures -> still ONE award (review #7)
        _seed_capture(db, "by2", "DE-BY", 2, may)
        _seed_capture(db, "by3", "DE-BY", 2, may)
        db.add(User(id="by_idle", username="by_idle", region_code="DE-BY"))  # member, NO capture
        db.commit()
        settle_region_month(db, "2026-05"); db.commit()
        awards = db.query(RegionAward).filter_by(period_label="2026-05").all()
        assert db.query(RegionAward).filter_by(user_id="by1").count() == 1   # one per user
        assert "by_idle" not in {a.user_id for a in awards}                  # contributors only


def test_settle_no_qualified_region():
    may = datetime(2026, 5, 10, tzinfo=timezone.utc)
    with SessionLocal() as db:
        _seed_capture(db, "by1", "DE-BY", 5, may)   # only 1 member < MIN_ACTIVE_MEMBERS
        db.commit()
        assert settle_region_month(db, "2026-05") == 0


def test_settle_idempotent_rerun():
    may = datetime(2026, 5, 10, tzinfo=timezone.utc)
    with SessionLocal() as db:
        for u in ("by1", "by2", "by3"):
            _seed_capture(db, u, "DE-BY", 2, may)
        db.commit()
        assert settle_region_month(db, "2026-05") == 3
        db.commit()
        assert settle_region_month(db, "2026-05") == 0   # per-user idempotent
        assert db.query(RegionAward).filter_by(period_label="2026-05").count() == 3


def test_settle_created_at_windowing_and_region_change_persistence():
    may = datetime(2026, 5, 10, tzinfo=timezone.utc)
    june = datetime(2026, 6, 10, tzinfo=timezone.utc)
    with SessionLocal() as db:
        for u in ("by1", "by2", "by3"):
            _seed_capture(db, u, "DE-BY", 2, may)
        # a DE-BY member who contributed ONLY in June must NOT earn the May title
        # (Activity.created_at window — the same window region_battle scores on)
        _seed_capture(db, "by_june", "DE-BY", 2, june)
        db.commit()
        settle_region_month(db, "2026-05"); db.commit()
        awarded = {a.user_id for a in db.query(RegionAward).filter_by(period_label="2026-05").all()}
        assert awarded == {"by1", "by2", "by3"}                    # by_june excluded (June-only)
        assert db.query(RegionAward).filter_by(user_id="by_june", period_label="2026-05").count() == 0
        # changing by1's region afterward must NOT rewrite the May award (review #6)
        db.get(User, "by1").region_code = "DE-NW"
        db.commit()
        may_award = db.query(RegionAward).filter_by(user_id="by1", period_label="2026-05").one()
        assert may_award.region_code == "DE-BY" and may_award.region_name  # unchanged, permanent


# ---------------------------------------------------------------------------
# Task 3: run_region_settlement (catch-up) + list_region_awards_for_user
# ---------------------------------------------------------------------------


def _mk_monthly_season(db, year, month):
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    end = datetime(year + (month == 12), 1 if month == 12 else month + 1, 1, tzinfo=timezone.utc)
    db.add(SeasonModel(name=f"Month {year}-{month:02d}", type="monthly", starts_at=start, ends_at=end, status="active"))
    db.flush()


def test_run_catches_up_two_months():
    now = datetime(2026, 6, 1, 6, 20, tzinfo=timezone.utc)  # settle April + May (both closed)
    with SessionLocal() as db:
        _mk_monthly_season(db, 2026, 4); _mk_monthly_season(db, 2026, 5)
        for u in ("by1", "by2", "by3"):
            _seed_capture(db, u, "DE-BY", 2, datetime(2026, 4, 10, tzinfo=timezone.utc))
            _seed_capture(db, u + "m", "DE-BY", 2, datetime(2026, 5, 10, tzinfo=timezone.utc))
        db.commit()
        r = run_region_settlement(db, now=now)
        assert r.periods_processed == 2 and r.awards_created == 6
        assert {c["period_label"] for c in r.champions} == {"2026-04", "2026-05"}


def test_run_idempotent_second_run():
    now = datetime(2026, 6, 1, 6, 20, tzinfo=timezone.utc)
    with SessionLocal() as db:
        _mk_monthly_season(db, 2026, 5)
        for u in ("by1", "by2", "by3"):
            _seed_capture(db, u, "DE-BY", 2, datetime(2026, 5, 10, tzinfo=timezone.utc))
        db.commit()
        run_region_settlement(db, now=now)
        r2 = run_region_settlement(db, now=now)
        assert r2.awards_created == 0
        assert db.query(RegionAward).count() == 3


def test_run_explicit_period_label():
    with SessionLocal() as db:
        for u in ("by1", "by2", "by3"):
            _seed_capture(db, u, "DE-BY", 2, datetime(2026, 3, 10, tzinfo=timezone.utc))
        db.commit()
        r = run_region_settlement(db, period_label="2026-03")
        assert r.periods_processed == 1 and r.awards_created == 3


def test_list_region_awards_ordering_and_shape():
    s_apr, _ = month_window_for_label("2026-04")
    s_may, _ = month_window_for_label("2026-05")
    with SessionLocal() as db:
        db.add(RegionAward(user_id="u1", period_label="2026-04", period_start=s_apr, region_code="DE-BY",
                           region_name="Bayern", rank=1, tier="champion", score_snapshot=2.0, members_count=3))
        db.add(RegionAward(user_id="u1", period_label="2026-05", period_start=s_may, region_code="DE-BE",
                           region_name="Berlin", rank=1, tier="champion", score_snapshot=1.5, members_count=4))
        db.commit()
        rows = list_region_awards_for_user(db, "u1")
        assert [r["period_label"] for r in rows] == ["2026-05", "2026-04"]   # newest first
        assert set(rows[0]) == {"period_label", "period_start", "region_code", "region_name",
                                "rank", "tier", "score_snapshot", "members_count", "created_at"}
        # pagination
        assert [r["period_label"] for r in list_region_awards_for_user(db, "u1", limit=1, offset=1)] == ["2026-04"]


# ---------------------------------------------------------------------------
# Task 4: POST /internal/run-region-settlement cron endpoint
# ---------------------------------------------------------------------------

from fastapi.testclient import TestClient
from app.main import app

_client = TestClient(app)


def test_run_region_settlement_endpoint_requires_token(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_TOKEN", "secret")
    assert _client.post("/internal/run-region-settlement").status_code == 403
    assert _client.post("/internal/run-region-settlement", headers={"X-Internal-Token": "wrong"}).status_code == 403
    monkeypatch.delenv("INTERNAL_API_TOKEN", raising=False)
    assert _client.post("/internal/run-region-settlement", headers={"X-Internal-Token": "x"}).status_code == 503


def test_run_region_settlement_endpoint_runs(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_TOKEN", "test-token")
    resp = _client.post("/internal/run-region-settlement", headers={"X-Internal-Token": "test-token"})
    assert resp.status_code == 200
    assert set(resp.json()) == {"periods_processed", "awards_created", "champions"}


# ---------------------------------------------------------------------------
# Task 5: GET /stats/region-awards read endpoint
# ---------------------------------------------------------------------------


def _register_user(email="ra@x.com", username="rauser"):
    body = _client.post("/auth/register",
                        json={"email": email, "username": username, "password": "password123", "age_confirmed": True}).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def test_region_awards_endpoint():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    uid, h = _register_user()
    s, _ = month_window_for_label("2026-05")
    with SessionLocal() as db:
        db.add(RegionAward(user_id=uid, period_label="2026-05", period_start=s, region_code="DE-BY",
                           region_name="Bayern", rank=1, tier="champion", score_snapshot=2.0, members_count=3))
        db.commit()
    resp = _client.get("/stats/region-awards", headers=h)
    assert resp.status_code == 200
    body = resp.json()
    assert body["limit"] == 50 and body["offset"] == 0
    assert len(body["awards"]) == 1 and body["awards"][0]["region_name"] == "Bayern"
    assert _client.get("/stats/region-awards?limit=0", headers=h).status_code == 422
    assert _client.get("/stats/region-awards?limit=101", headers=h).status_code == 422
    assert _client.get("/stats/region-awards").status_code == 401


def test_region_awards_endpoint_empty():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    _, h = _register_user(email="ra2@x.com", username="rauser2")
    assert _client.get("/stats/region-awards", headers=h).json()["awards"] == []


def test_run_region_settlement_endpoint_explicit_period(monkeypatch):
    """POST ?period=YYYY-MM forwards period_label to run_region_settlement."""
    monkeypatch.setenv("INTERNAL_API_TOKEN", "test-token")
    may = datetime(2026, 5, 10, tzinfo=timezone.utc)
    with SessionLocal() as db:
        for u in ("ep1", "ep2", "ep3"):
            _seed_capture(db, u, "DE-BY", 2, may)
        db.commit()
    resp = _client.post(
        "/internal/run-region-settlement",
        params={"period": "2026-05"},
        headers={"X-Internal-Token": "test-token"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["periods_processed"] == 1
    assert body["awards_created"] == 3
    assert body["champions"][0]["period_label"] == "2026-05"
