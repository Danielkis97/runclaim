from __future__ import annotations

import os
import uuid

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.session import engine
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _auth(email: str = "alice@example.com", username: str = "alice") -> dict:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


def _activity(started_at: str, distance_m: float = 800.0) -> dict:
    """Closed loop in Berlin Mitte. Each GPS row carries a distinct timestamp
    so the backend's route-cleaning pipeline computes a real distance."""
    from datetime import datetime, timedelta
    base = datetime.fromisoformat(started_at.replace("Z", "+00:00"))
    timestamps = [(base + timedelta(seconds=offset)).isoformat().replace("+00:00", "Z") for offset in (0, 150, 300, 450, 600)]
    return {
        "id": str(uuid.uuid4()),
        "type": "run",
        "started_at": started_at,
        "ended_at": timestamps[-1],
        "duration_seconds": 600,
        "distance_m": distance_m,
        "avg_speed_kmh": 8.0,
        "max_speed_kmh": 10.0,
        "avg_pace_sec_km": 450,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.5200, "lng": 13.4050, "timestamp": timestamps[0], "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4050, "timestamp": timestamps[1], "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4115, "timestamp": timestamps[2], "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 90, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4115, "timestamp": timestamps[3], "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 180, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4050, "timestamp": timestamps[4], "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 270, "provider": "fused"},
        ],
    }


def test_recap_empty_year_returns_zeros():
    h = _auth()
    response = client.get("/stats/recap?year=2026", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert body["year"] == 2026
    assert body["totals"]["activities"] == 0
    assert body["totals"]["distance_m"] == 0
    assert body["longest_run"] is None


def test_recap_filters_by_year():
    h = _auth()
    client.post("/activities/analyze", json=_activity("2025-08-15T10:00:00Z"), headers=h)
    client.post("/activities/analyze", json=_activity("2026-01-04T10:00:00Z"), headers=h)
    body_2025 = client.get("/stats/recap?year=2025", headers=h).json()
    body_2026 = client.get("/stats/recap?year=2026", headers=h).json()
    assert body_2025["totals"]["activities"] == 1
    assert body_2026["totals"]["activities"] == 1


def test_recap_picks_longest_run():
    h = _auth()
    client.post("/activities/analyze", json=_activity("2026-03-01T10:00:00Z"), headers=h)
    client.post("/activities/analyze", json=_activity("2026-04-01T10:00:00Z"), headers=h)
    body = client.get("/stats/recap?year=2026", headers=h).json()
    assert body["longest_run"] is not None
    assert body["longest_run"]["distance_m"] > 0


def test_recap_best_month_and_weekday():
    h = _auth()
    # Two activities in May, one in June — May should win the best-month slot.
    client.post("/activities/analyze", json=_activity("2026-05-10T10:00:00Z"), headers=h)
    client.post("/activities/analyze", json=_activity("2026-05-12T10:00:00Z"), headers=h)
    client.post("/activities/analyze", json=_activity("2026-06-10T10:00:00Z"), headers=h)
    body = client.get("/stats/recap?year=2026", headers=h).json()
    assert body["best_month"]["key"] == "2026-05"
    assert body["heaviest_weekday"]["key"] in {"mon", "tue", "wed", "thu", "fri", "sat", "sun"}


def test_recap_year_omitted_defaults_to_current_year():
    h = _auth()
    body = client.get("/stats/recap", headers=h).json()
    from datetime import datetime, timezone
    assert body["year"] == datetime.now(timezone.utc).year


def test_recap_includes_touch_captures():
    h = _auth()
    payload = _activity("2026-03-01T10:00:00Z")
    payload["type"] = "walk_capture"
    # Need GPS spread wide enough for the touch-capture pipeline.
    payload["points"] = [
        {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-03-01T10:00:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
        {"lat": 52.5215, "lng": 13.4050, "timestamp": "2026-03-01T10:03:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
        {"lat": 52.5230, "lng": 13.4050, "timestamp": "2026-03-01T10:06:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
        {"lat": 52.5245, "lng": 13.4050, "timestamp": "2026-03-01T10:09:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
        {"lat": 52.5260, "lng": 13.4050, "timestamp": "2026-03-01T10:12:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
        {"lat": 52.5275, "lng": 13.4050, "timestamp": "2026-03-01T10:15:00Z", "accuracy_m": 4, "altitude_m": 50, "speed_mps": 1.4, "heading": 0, "provider": "fused"},
    ]
    payload["duration_seconds"] = 900
    payload["distance_m"] = 900.0
    client.post("/activities/analyze", json=payload, headers=h)
    body = client.get("/stats/recap?year=2026", headers=h).json()
    assert body["totals"]["touch_captures"] >= 1


def _mk_season(db, year, month):
    from app.db.models import SeasonModel
    from datetime import datetime, timezone
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    end = datetime(year + (month == 12), 1 if month == 12 else month + 1, 1, tzinfo=timezone.utc)
    s = SeasonModel(name=f"Month {year}-{month:02d}", type="monthly", starts_at=start, ends_at=end, status="settled")
    db.add(s); db.flush()
    return s


def _season_award(db, uid, season, board, rank, tier):
    from app.db.models import SeasonAward
    db.add(SeasonAward(user_id=uid, season_id=season.id, season_name=season.name,
                       leaderboard_type=board, rank=rank, tier=tier, points_snapshot=10))


def _region_award(db, uid, year, month, region="DE-BY", name="Bayern"):
    from app.db.models import RegionAward
    from datetime import datetime, timezone
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    db.add(RegionAward(user_id=uid, period_label=f"{year}-{month:02d}", period_start=start,
                       region_code=region, region_name=name, rank=1, tier="champion",
                       score_snapshot=2.0, members_count=3))


def test_recap_prestige_year_scoped():
    from app.db.session import SessionLocal
    reg = client.post("/auth/register", json={"email": "yp@x.com", "username": "ypuser", "password": "password123", "age_confirmed": True}).json()
    h = {"Authorization": f"Bearer {reg['access_token']}"}; uid = reg["user"]["id"]
    with SessionLocal() as db:
        # 2026: one month with 3 awards (2 champion + 1 podium) + a region title; plus a 2nd region month
        s = _mk_season(db, 2026, 5)
        _season_award(db, uid, s, "overall", 1, "champion")
        _season_award(db, uid, s, "running", 1, "champion")
        _season_award(db, uid, s, "walking", 2, "podium")
        _region_award(db, uid, 2026, 5)
        _region_award(db, uid, 2026, 6)
        # 2025: must NOT count for 2026
        s_prev = _mk_season(db, 2025, 5); _season_award(db, uid, s_prev, "overall", 1, "champion")
        _region_award(db, uid, 2025, 5)
        db.commit()
    p = client.get("/stats/recap?year=2026", headers=h).json()["prestige"]
    assert p["season_award_count"] == 3           # awards, not months (review #5)
    assert p["season_champion_count"] == 2         # champion-tier only
    assert p["region_title_count"] == 2
    assert [r["period_label"] for r in p["region_titles"]] == ["2026-06", "2026-05"]  # newest first
    assert p["region_titles"][0]["region_name"] == "Bayern"   # snapshot


def test_recap_prestige_empty_year_block_present():
    h = _auth("emptyp@x.com", "emptypuser")
    p = client.get("/stats/recap?year=2026", headers=h).json()["prestige"]
    assert p == {"season_award_count": 0, "season_champion_count": 0, "region_titles": [], "region_title_count": 0}


def test_recap_prestige_default_year_present():
    h = _auth("defp@x.com", "defpuser")
    body = client.get("/stats/recap", headers=h).json()   # no year -> current year
    assert "prestige" in body and body["prestige"]["season_award_count"] == 0


def test_recap_total_captures_excludes_blocked_and_refresh():
    # The year-in-review capture headline must count only real captures
    # (neutral + takeover), not blocked / refresh / private events.
    from datetime import datetime, timezone

    from app.db.models import Activity, CaptureEventModel
    from app.db.session import SessionLocal

    reg = client.post(
        "/auth/register",
        json={"email": "recapper@example.com", "username": "recapper", "password": "password123", "age_confirmed": True},
    ).json()
    h = {"Authorization": f"Bearer {reg['access_token']}"}
    uid = reg["user"]["id"]
    with SessionLocal() as db:
        db.add(Activity(
            id="recap-act", user_id=uid, type="run",
            started_at=datetime(2026, 4, 1, 10, tzinfo=timezone.utc), ended_at=datetime(2026, 4, 1, 10, 30, tzinfo=timezone.utc),
            duration_seconds=1800, moving_duration_seconds=1800, distance_m=1000, avg_speed_kmh=6, max_speed_kmh=8,
            avg_pace_sec_km=600, pause_ratio=0, gps_quality_score=0.9, anti_cheat_score=95, claim_integrity=1.0,
            is_valid_for_capture=True, analysis_status="valid_capture",
        ))
        db.commit()
        for i, ctype in enumerate(["neutral", "takeover", "blocked_protected", "refresh", "private"]):
            db.add(CaptureEventModel(
                activity_id="recap-act", user_id=uid, h3_cell_id=f"r{i}", new_owner_id=uid,
                capture_type=ctype, capture_score=1.0, points_awarded=1,
            ))
        db.commit()
    body = client.get("/stats/recap?year=2026", headers=h).json()
    assert body["totals"]["captures"] == 2
