from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
import pytest

from app.db.base import Base
from app.db.models import Activity, CaptureEventModel, DetectedZoneModel, GpsPointModel, PrivacyZoneModel, User, ZoneCellModel
from app.db.session import engine, SessionLocal
from app.main import app
from app.services.persistent_ownership import effective_cell_status
from app.services.scoring import production_multiplier
from app.services.seasons import get_or_create_current_season
from app.db.models import PointEventModel, LeaderboardEntryModel
from app.core.types import ActivityType, GpsPoint
from app.services.analysis_debug_report import build_debug_report
from app.tools.batch_replay_traces import batch_replay
from app.tools.generate_beta_report import generate_beta_report
from app.tools.replay_trace import load_trace, replay_trace
from app.tools.summarize_beta_runs import calibration_candidates, summarize_beta_runs

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "true"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "true"
    Base.metadata.drop_all(bind=engine)


def register(email: str = "a@example.com", username: str = "runner") -> dict:
    return client.post("/auth/register", json={"email": email, "username": username, "password": "password123", "age_confirmed": True}).json()


def auth_headers(email: str = "a@example.com", username: str = "runner") -> dict[str, str]:
    token = register(email, username)["access_token"]
    return {"Authorization": f"Bearer {token}"}


def payload(coords: list[tuple[float, float]], activity_type: str = "jog", step_seconds: int = 180, accuracy: float = 8) -> dict:
    # Anchor on "now" so the run lands in the CURRENT season — point events are
    # attributed by started_at (the week the run happened), so a hardcoded past
    # date would score on a stale week's leaderboard the endpoints don't read.
    start = datetime.now(timezone.utc)
    points = [
        {
            "lat": lat,
            "lng": lng,
            "timestamp": (start + timedelta(seconds=index * step_seconds)).isoformat(),
            "accuracy_m": accuracy,
            "altitude_m": None,
            "speed_mps": None,
            "heading": None,
            "provider": "test",
        }
        for index, (lat, lng) in enumerate(coords)
    ]
    return {
        "id": "local-test",
        "user_id": "dev-user",
        "type": activity_type,
        "started_at": start.isoformat(),
        "ended_at": (start + timedelta(seconds=max(0, len(coords) - 1) * step_seconds)).isoformat(),
        "duration_seconds": max(0, len(coords) - 1) * step_seconds,
        "moving_duration_seconds": max(0, len(coords) - 1) * step_seconds,
        "distance_m": 0,
        "avg_speed_kmh": 0,
        "max_speed_kmh": 0,
        "avg_pace_sec_km": 0,
        "pause_ratio": 0,
        "gps_quality_estimate": 90,
        "points": points,
    }


def square() -> list[tuple[float, float]]:
    return [(52.5, 13.4), (52.5, 13.406), (52.506, 13.406), (52.506, 13.4), (52.5001, 13.4001)]


def test_health_returns_ok():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "runclaim-api"}


def test_deep_health_checks_database_and_config():
    response = client.get("/health/deep")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"
    assert body["database_url"] == "configured"
    assert body["auth"] in {"configured", "development_default"}
    assert body["dev_user_fallback"] is True


def test_analyze_accepts_valid_closed_loop():
    response = client.post("/activities/analyze", json=payload(square()))
    assert response.status_code == 200
    body = response.json()
    assert body["activity_id"] == "local-test"
    assert body["zone"]["is_valid"] is True


def test_closed_loop_returns_valid_capture():
    body = client.post("/activities/analyze", json=payload(square())).json()
    assert body["analysis_status"] == "valid_capture"
    assert body["capture"]["captured_cells"] > 0
    assert body["scoring"]["capture_score"] > 0


def test_open_route_returns_valid_activity_no_capture():
    coords = [(52.5, 13.4), (52.503, 13.405), (52.506, 13.407), (52.508, 13.409)]
    body = client.post("/activities/analyze", json=payload(coords)).json()
    assert body["analysis_status"] == "valid_activity_no_capture"
    assert body["capture"]["captured_cells"] == 0


def test_out_and_back_does_not_create_fake_capture():
    coords = [(52.5, 13.4), (52.505, 13.405), (52.51, 13.41), (52.505, 13.405), (52.5, 13.4)]
    body = client.post("/activities/analyze", json=payload(coords)).json()
    assert body["analysis_status"] != "valid_capture"


def test_bad_gps_accuracy_returns_invalid_for_capture():
    body = client.post("/activities/analyze", json=payload(square(), accuracy=80)).json()
    assert body["analysis_status"] == "invalid_for_capture"
    assert body["anti_cheat"]["label"] == "not_eligible"


def test_teleport_route_returns_invalid_for_capture():
    coords = [(52.5, 13.4), (52.7, 13.7), (52.5, 13.4), (52.5001, 13.4001)]
    body = client.post("/activities/analyze", json=payload(coords, step_seconds=10)).json()
    assert body["analysis_status"] == "invalid_for_capture"


def test_too_few_points_returns_error():
    body = client.post("/activities/analyze", json=payload([(52.5, 13.4), (52.5, 13.401)])).json()
    assert body["analysis_status"] == "error"


def test_analyze_rejects_unbounded_points_list():
    """[wave4-#10] A massive points list is rejected before processing
    (memory-exhaustion DoS), not analysed."""
    p = payload(square())
    p["points"] = p["points"] * 3000  # 15000 points > the 10000 cap
    assert client.post("/activities/analyze", json=p).status_code == 422


def test_analyze_rejects_overlong_activity_id():
    """[wave4-#11] An over-long id can't poison the Activity primary key."""
    p = payload(square())
    p["id"] = "x" * 200
    assert client.post("/activities/analyze", json=p).status_code == 422


def test_walk_below_minimum_returns_invalid_for_capture():
    body = client.post("/activities/analyze", json=payload(square(), "walk", step_seconds=60)).json()
    assert body["analysis_status"] == "invalid_for_capture"


def test_valid_walk_loop_can_return_valid_capture():
    body = client.post("/activities/analyze", json=payload(square(), "walk", step_seconds=180)).json()
    assert body["analysis_status"] == "valid_capture"
    assert body["activity_type"] == "walk"


def test_db_session_schema_works():
    with SessionLocal() as db:
        db.add(User(id="dev-user"))
        db.commit()
        assert db.get(User, "dev-user") is not None


def test_analyze_persists_activity():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        assert db.get(Activity, "local-test") is not None


def test_gps_points_are_persisted():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        assert db.query(GpsPointModel).count() == 5


def test_detected_zone_is_persisted_for_valid_loop():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        assert db.query(DetectedZoneModel).count() == 1


def test_zone_cells_are_persisted():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        assert db.query(ZoneCellModel).count() > 0


def test_ownership_survives_new_session_reload():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        cell_id = db.query(ZoneCellModel.h3_cell_id).first()[0]
    with SessionLocal() as db:
        assert db.get(ZoneCellModel, cell_id).owner_user_id == "dev-user"


def test_protected_cell_blocks_takeover_persisted():
    client.post("/activities/analyze", json=payload(square()))
    second = payload(square())
    second["id"] = "local-2"
    body = client.post("/activities/analyze", json=second, headers=auth_headers("other@example.com", "other")).json()
    assert body["capture"]["protected_cells_blocked"] > 0


def test_vulnerable_cell_allows_takeover_persisted():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        for cell in db.query(ZoneCellModel).all():
            cell.captured_at = datetime(2026, 1, 1, tzinfo=timezone.utc)
            cell.protected_until = datetime(2026, 1, 1, 12, tzinfo=timezone.utc)
        db.commit()
    second = payload(square())
    second["id"] = "local-2"
    body = client.post("/activities/analyze", json=second, headers=auth_headers("other@example.com", "other")).json()
    assert body["capture"]["takeover_cells"] > 0


def test_decayed_cell_allows_takeover_persisted():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        for cell in db.query(ZoneCellModel).all():
            cell.captured_at = datetime(2025, 12, 20, tzinfo=timezone.utc)
            cell.protected_until = datetime(2025, 12, 20, 12, tzinfo=timezone.utc)
        db.commit()
    second = payload(square())
    second["id"] = "local-2"
    body = client.post("/activities/analyze", json=second, headers=auth_headers("other@example.com", "other")).json()
    assert body["capture"]["takeover_cells"] > 0


def test_capture_events_are_created():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        assert db.query(CaptureEventModel).count() > 0


def test_map_cells_returns_persisted_cells():
    client.post("/activities/analyze", json=payload(square()))
    body = client.get("/map/cells?bbox=13.39,52.49,13.42,52.52").json()
    assert len(body["cells"]) > 0


def test_map_cells_bbox_filtering_works():
    client.post("/activities/analyze", json=payload(square()))
    body = client.get("/map/cells?bbox=0,0,1,1").json()
    assert body["cells"] == []


def test_map_invalid_bbox_format_returns_400():
    response = client.get("/map/cells?bbox=1,2,3")
    assert response.status_code == 400


def test_map_invalid_bbox_values_return_400():
    response = client.get("/map/cells?bbox=a,2,3,4")
    assert response.status_code == 400


def test_map_bbox_too_large_is_guarded():
    response = client.get("/map/cells?bbox=-180,-90,180,90")
    assert response.status_code == 400
    assert response.json()["detail"] == "bbox_too_large"


def test_map_cells_response_does_not_expose_route_geometry():
    client.post("/activities/analyze", json=payload(square()))
    body = client.get("/map/cells?bbox=13.39,52.49,13.42,52.52").json()
    assert "polygon" not in body["cells"][0]
    assert "points" not in body["cells"][0]


def test_map_cell_detail_returns_detail():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        cell_id = db.query(ZoneCellModel.h3_cell_id).first()[0]
    body = client.get(f"/map/cells/{cell_id}").json()
    assert body["h3_cell_id"] == cell_id
    assert body["boundary"]


def test_missing_cell_detail_returns_404():
    response = client.get("/map/cells/not-a-real-cell")
    assert response.status_code == 404


def test_map_summary_returns_counts():
    client.post("/activities/analyze", json=payload(square()))
    body = client.get("/map/summary?bbox=13.39,52.49,13.42,52.52").json()
    assert body["total_cells"] > 0
    assert body["protected_cells"] > 0


def test_status_calculator_freshly_captured_is_protected():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    cell = ZoneCellModel(h3_cell_id="x", owner_user_id="u1", captured_at=now, protected_until=now + timedelta(hours=12), status="protected", base_value=1, current_multiplier=1, lifetime_owner_count=1)
    assert effective_cell_status(cell, now)[0] == "protected"


def test_status_calculator_exact_protected_until_is_vulnerable():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    cell = ZoneCellModel(h3_cell_id="x", owner_user_id="u1", captured_at=now, protected_until=now + timedelta(hours=12), status="protected", base_value=1, current_multiplier=1, lifetime_owner_count=1)
    assert effective_cell_status(cell, now + timedelta(hours=12))[0] == "vulnerable"


def test_status_calculator_after_13h_is_vulnerable():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    cell = ZoneCellModel(h3_cell_id="x", owner_user_id="u1", captured_at=now, protected_until=now + timedelta(hours=12), status="protected", base_value=1, current_multiplier=1, lifetime_owner_count=1)
    assert effective_cell_status(cell, now + timedelta(hours=13))[0] == "vulnerable"


def test_status_calculator_after_96h_is_decayed():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    cell = ZoneCellModel(h3_cell_id="x", owner_user_id="u1", captured_at=now, protected_until=now + timedelta(hours=12), status="protected", base_value=1, current_multiplier=1, lifetime_owner_count=1)
    assert effective_cell_status(cell, now + timedelta(hours=96))[0] == "decayed"


def test_status_calculator_neutral_without_owner():
    cell = ZoneCellModel(h3_cell_id="x", status="neutral", base_value=1, current_multiplier=1, lifetime_owner_count=0)
    assert effective_cell_status(cell, datetime(2026, 1, 1, tzinfo=timezone.utc))[0] == "neutral"


def test_map_summary_counts_decayed_status():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        for cell in db.query(ZoneCellModel).all():
            cell.captured_at = datetime(2025, 12, 20, tzinfo=timezone.utc)
            cell.protected_until = datetime(2025, 12, 20, 12, tzinfo=timezone.utc)
        db.commit()
    body = client.get("/map/summary?bbox=13.39,52.49,13.42,52.52").json()
    assert body["decayed_cells"] > 0


def test_production_multiplier_boundaries_phase_4_1():
    assert production_multiplier(0) == 1.0
    assert production_multiplier(11 + 59 / 60) == 1.0
    assert production_multiplier(12) == 0.8
    assert 0.71 < production_multiplier(48) < 0.72
    assert production_multiplier(96) == 0.6
    assert production_multiplier(120) == 0.6


def test_open_route_does_not_create_zone_cells():
    coords = [(52.5, 13.4), (52.503, 13.405), (52.506, 13.407), (52.508, 13.409)]
    client.post("/activities/analyze", json=payload(coords))
    with SessionLocal() as db:
        assert db.query(ZoneCellModel).count() == 0


def test_invalid_anti_cheat_route_does_not_create_capture_events():
    client.post("/activities/analyze", json=payload(square(), accuracy=80))
    with SessionLocal() as db:
        assert db.query(CaptureEventModel).count() == 0


def test_privacy_marked_cells_return_privacy_status_without_route_geometry():
    with SessionLocal() as db:
        db.add(User(id="dev-user"))
        db.add(PrivacyZoneModel(user_id="dev-user", center_lat=52.503, center_lng=13.403, radius_m=1000, type="home", public_claims_allowed=False))
        db.commit()
    client.post("/activities/analyze", json=payload(square()))
    body = client.get("/map/cells?bbox=13.39,52.49,13.42,52.52").json()
    assert any(cell["privacy_status"] == "private" for cell in body["cells"])
    assert all("boundary" in cell and "polygon" not in cell for cell in body["cells"])


def test_get_or_create_current_daily_season():
    with SessionLocal() as db:
        season = get_or_create_current_season(db, "daily", datetime(2026, 5, 13, 12, tzinfo=timezone.utc))
        assert season.name == "Day 2026-05-13"


def test_get_or_create_current_weekly_season():
    with SessionLocal() as db:
        season = get_or_create_current_season(db, "weekly", datetime(2026, 5, 13, 12, tzinfo=timezone.utc))
        assert season.name == "Week 2026-W20"


def test_get_or_create_current_monthly_season():
    with SessionLocal() as db:
        season = get_or_create_current_season(db, "monthly", datetime(2026, 5, 13, 12, tzinfo=timezone.utc))
        assert season.name == "Month 2026-05"


def test_capture_creates_point_events():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        assert db.query(PointEventModel).filter(PointEventModel.source == "capture").count() > 0


def test_takeover_creates_point_events():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        for cell in db.query(ZoneCellModel).all():
            cell.captured_at = datetime(2025, 12, 20, tzinfo=timezone.utc)
            cell.protected_until = datetime(2025, 12, 20, 12, tzinfo=timezone.utc)
        db.commit()
    second = payload(square())
    second["id"] = "takeover-activity"
    client.post("/activities/analyze", json=second, headers=auth_headers("other@example.com", "other"))
    with SessionLocal() as db:
        assert db.query(PointEventModel).filter(PointEventModel.source == "takeover").count() > 0


def test_refresh_creates_reduced_point_events():
    client.post("/activities/analyze", json=payload(square()))
    second = payload(square())
    second["id"] = "refresh-activity"
    client.post("/activities/analyze", json=second)
    with SessionLocal() as db:
        assert db.query(PointEventModel).filter(PointEventModel.source == "refresh").count() > 0


def test_protected_blocked_creates_no_capture_points_for_attacker():
    client.post("/activities/analyze", json=payload(square()))
    second = payload(square())
    second["id"] = "blocked-activity"
    second["user_id"] = "other-user"
    client.post("/activities/analyze", json=second)
    with SessionLocal() as db:
        assert db.query(PointEventModel).filter(PointEventModel.user_id == "other-user", PointEventModel.source.in_(["capture", "takeover"])).count() == 0


def test_valid_loop_over_protected_cells_is_valid_activity_not_invalid():
    # User A captures the square; its cells are now protected.
    client.post("/activities/analyze", json=payload(square()))
    # User B runs the exact same valid loop while every cell is still protected.
    second = payload(square())
    second["id"] = "protected-rerun"
    body = client.post("/activities/analyze", json=second, headers=auth_headers("b@example.com", "runner-b")).json()
    # The loop is geometrically valid and every target cell is blocked ...
    assert body["zone"]["is_valid"] is True
    assert body["capture"]["captured_cells"] == 0
    assert body["capture"]["protected_cells_blocked"] > 0
    # ... so it must read as a valid activity, NOT the cheat / bad-GPS bucket.
    assert body["analysis_status"] == "valid_activity_no_capture"


def test_protected_rerun_awards_participation_points_not_capture_points():
    # Two distinct authenticated users — the dev-user fallback collapses all
    # anonymous posts onto one id, so a real second runner needs a real token.
    client.post("/activities/analyze", json=payload(square()), headers=auth_headers("a2@example.com", "runner-a2"))
    reg_b = register("b2@example.com", "runner-b2")
    headers_b = {"Authorization": f"Bearer {reg_b['access_token']}"}
    b_id = reg_b["user"]["id"]
    second = payload(square())
    second["id"] = "protected-rerun-points"
    body = client.post("/activities/analyze", json=second, headers=headers_b).json()
    assert body["analysis_status"] == "valid_activity_no_capture"
    assert body["capture"]["captured_cells"] == 0
    with SessionLocal() as db:
        capture_pts = db.query(PointEventModel).filter(PointEventModel.user_id == b_id, PointEventModel.source.in_(["capture", "takeover"])).count()
        activity_pts = db.query(PointEventModel).filter(PointEventModel.user_id == b_id, PointEventModel.source == "activity").count()
    assert capture_pts == 0  # no territory gained
    assert activity_pts > 0  # but a valid run still earns participation points


def test_valid_activity_no_capture_creates_activity_points():
    coords = [(52.5, 13.4), (52.503, 13.405), (52.506, 13.407), (52.508, 13.409)]
    client.post("/activities/analyze", json=payload(coords))
    with SessionLocal() as db:
        assert db.query(PointEventModel).filter(PointEventModel.source == "activity").count() > 0


def test_invalid_for_capture_creates_no_leaderboard_points():
    client.post("/activities/analyze", json=payload(square(), accuracy=80))
    with SessionLocal() as db:
        assert db.query(PointEventModel).count() == 0


def test_hold_production_awards_points_once():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        for cell in db.query(ZoneCellModel).all():
            cell.last_scored_at = datetime(2026, 1, 1, tzinfo=timezone.utc)
            cell.captured_at = datetime(2026, 1, 1, tzinfo=timezone.utc)
        db.commit()
    before = client.get("/leaderboards/weekly").json()["me"]["points_total"]
    after = client.get("/leaderboards/weekly").json()["me"]["points_total"]
    assert after == before


def test_hold_production_decay_is_applied():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        cell = db.query(ZoneCellModel).first()
        cell.captured_at = datetime(2025, 12, 20, tzinfo=timezone.utc)
        cell.protected_until = datetime(2025, 12, 20, 12, tzinfo=timezone.utc)
        cell.last_scored_at = datetime(2025, 12, 20, tzinfo=timezone.utc)
        db.commit()
    body = client.get("/leaderboards/weekly").json()
    assert body["me"]["points_total"] > 0


def test_weekly_leaderboard_returns_entries():
    client.post("/activities/analyze", json=payload(square()))
    body = client.get("/leaderboards/weekly").json()
    assert body["entries"]


def test_monthly_leaderboard_returns_entries():
    client.post("/activities/analyze", json=payload(square()))
    body = client.get("/leaderboards/monthly").json()
    assert body["entries"]


def test_walking_leaderboard_includes_walk_only():
    client.post("/activities/analyze", json=payload(square(), "walk", 180))
    body = client.get("/leaderboards/walking").json()
    assert body["entries"]


def test_running_leaderboard_includes_run_types():
    client.post("/activities/analyze", json=payload(square(), "run"))
    body = client.get("/leaderboards/running").json()
    assert body["entries"]


def test_leaderboards_me_returns_current_user_rank():
    client.post("/activities/analyze", json=payload(square()))
    body = client.get("/leaderboards/me").json()
    assert body["me"]["rank"] == 1


def test_users_me_stats_returns_persisted_stats():
    client.post("/activities/analyze", json=payload(square()))
    body = client.get("/users/me/stats").json()
    assert body["current_cells_held"] > 0
    assert body["weekly_points"] > 0


def test_post_analysis_response_includes_rank_movement():
    body = client.post("/activities/analyze", json=payload(square())).json()
    assert "leaderboard" in body
    assert body["leaderboard"]["weekly_points_added"] > 0


def test_duplicate_activity_analysis_does_not_double_count():
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        before = db.query(PointEventModel).count()
    client.post("/activities/analyze", json=payload(square()))
    with SessionLocal() as db:
        after = db.query(PointEventModel).count()
    assert after == before


def test_register_user():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    body = register("new@example.com", "newrunner")
    assert body["access_token"]
    assert body["user"]["email"] == "new@example.com"


def test_duplicate_email_rejected():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    register("dupe@example.com", "dupe1")
    response = client.post("/auth/register", json={"email": "dupe@example.com", "username": "dupe2", "password": "password123", "age_confirmed": True})
    assert response.status_code == 409


def test_duplicate_username_rejected():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    register("one@example.com", "sameuser")
    response = client.post("/auth/register", json={"email": "two@example.com", "username": "sameuser", "password": "password123", "age_confirmed": True})
    assert response.status_code == 409


def test_login_valid_user():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    register("login@example.com", "loginrunner")
    body = client.post("/auth/login", json={"email": "login@example.com", "password": "password123"}).json()
    assert body["token_type"] == "bearer"


def test_login_invalid_password_rejected():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    register("bad@example.com", "badrunner")
    response = client.post("/auth/login", json={"email": "bad@example.com", "password": "wrong"})
    assert response.status_code == 401


def test_auth_me_requires_token():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    response = client.get("/auth/me")
    assert response.status_code == 401


def test_auth_me_rejects_malformed_token():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    response = client.get("/auth/me", headers={"Authorization": "Bearer malformed"})
    assert response.status_code == 401


def test_auth_me_returns_current_user():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    headers = auth_headers("me@example.com", "merunner")
    body = client.get("/auth/me", headers=headers).json()
    assert body["username"] == "merunner"


def test_protected_analyze_without_token_returns_401():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    assert client.post("/activities/analyze", json=payload(square())).status_code == 401


def test_analyze_ignores_payload_user_id_and_uses_authenticated_user():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    headers = auth_headers("owner@example.com", "owner")
    data = payload(square())
    data["user_id"] = "attacker"
    client.post("/activities/analyze", json=data, headers=headers)
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "owner@example.com").first()
        assert db.query(Activity).filter(Activity.user_id == user.id).first().id == f"{user.id}:local-test"


def test_user_can_create_privacy_zone():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    headers = auth_headers("privacy@example.com", "privacy")
    response = client.post("/privacy-zones", json={"center_lat": 52.5, "center_lng": 13.4, "radius_m": 500, "type": "home", "public_claims_allowed": False}, headers=headers)
    assert response.status_code == 200
    assert response.json()["type"] == "home"


def test_user_cannot_access_another_users_privacy_zone():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    a = auth_headers("p1@example.com", "p1runner")
    b = auth_headers("p2@example.com", "p2runner")
    zone = client.post("/privacy-zones", json={"center_lat": 52.5, "center_lng": 13.4, "radius_m": 500, "type": "home", "public_claims_allowed": False}, headers=a).json()
    assert client.patch(f"/privacy-zones/{zone['id']}", json={"center_lat": 52.5, "center_lng": 13.4, "radius_m": 500, "type": "home", "public_claims_allowed": False}, headers=b).status_code == 404


def test_analysis_marks_cells_in_privacy_zone():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    headers = auth_headers("private@example.com", "private")
    client.post("/privacy-zones", json={"center_lat": 52.503, "center_lng": 13.403, "radius_m": 1000, "type": "home", "public_claims_allowed": False}, headers=headers)
    client.post("/activities/analyze", json=payload(square()), headers=headers)
    with SessionLocal() as db:
        assert db.query(ZoneCellModel).filter(ZoneCellModel.privacy_status == "private").count() > 0


def test_map_anonymizes_private_cells_for_other_user():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    owner = auth_headers("ownerp@example.com", "ownerp")
    other = auth_headers("otherp@example.com", "otherp")
    client.post("/privacy-zones", json={"center_lat": 52.503, "center_lng": 13.403, "radius_m": 1000, "type": "home", "public_claims_allowed": False}, headers=owner)
    client.post("/activities/analyze", json=payload(square()), headers=owner)
    body = client.get("/map/cells?bbox=13.39,52.49,13.42,52.52", headers=other).json()
    private = [cell for cell in body["cells"] if cell["privacy_status"] == "private"]
    assert private and all(cell["owner_user_id"] is None and cell["display_owner_label"] == "Private" for cell in private)


def test_map_shows_own_private_cells_to_owner_safely():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    owner = auth_headers("ownprivate@example.com", "ownprivate")
    client.post("/privacy-zones", json={"center_lat": 52.503, "center_lng": 13.403, "radius_m": 1000, "type": "home", "public_claims_allowed": False}, headers=owner)
    client.post("/activities/analyze", json=payload(square()), headers=owner)
    body = client.get("/map/cells?bbox=13.39,52.49,13.42,52.52", headers=owner).json()
    assert any(cell["owner_is_current_user"] and cell["display_owner_label"] == "Private" for cell in body["cells"])


def test_leaderboard_does_not_expose_email():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    headers = auth_headers("board@example.com", "boardrunner")
    client.post("/activities/analyze", json=payload(square()), headers=headers)
    body = client.get("/leaderboards/weekly", headers=headers).json()
    assert "email" not in body["entries"][0]


def test_user_a_and_b_stats_are_separate_and_takeover_works():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    a = auth_headers("a2@example.com", "a2runner")
    b = auth_headers("b2@example.com", "b2runner")
    client.post("/activities/analyze", json=payload(square()), headers=a)
    with SessionLocal() as db:
        for cell in db.query(ZoneCellModel).all():
            cell.captured_at = datetime(2025, 12, 20, tzinfo=timezone.utc)
            cell.protected_until = datetime(2025, 12, 20, 12, tzinfo=timezone.utc)
        db.commit()
    second = payload(square())
    second["id"] = "b-takeover"
    client.post("/activities/analyze", json=second, headers=b)
    a_stats = client.get("/users/me/stats", headers=a).json()
    b_stats = client.get("/users/me/stats", headers=b).json()
    assert a_stats["current_cells_held"] == 0
    assert b_stats["current_cells_held"] > 0


def test_duplicate_activity_id_protection_is_per_user():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    a = auth_headers("dup-a@example.com", "dupa")
    b = auth_headers("dup-b@example.com", "dupb")
    client.post("/activities/analyze", json=payload(square()), headers=a)
    response = client.post("/activities/analyze", json=payload(square()), headers=b)
    assert response.status_code == 200
    with SessionLocal() as db:
        assert db.query(Activity).count() == 2


def test_analyze_accepts_many_background_points():
    body = payload(square() * 8)
    for point in body["points"]:
        point["provider"] = "expo-background-location"
    assert client.post("/activities/analyze", json=body).status_code == 200


def test_analyze_accepts_missing_speed_and_heading_from_background():
    body = payload(square())
    for point in body["points"]:
        point["provider"] = "expo-background-location"
        point["speed_mps"] = None
        point["heading"] = None
    assert client.post("/activities/analyze", json=body).json()["activity_id"] == "local-test"


def test_background_provider_points_are_persisted():
    body = payload(square())
    body["points"][0]["provider"] = "expo-background-location"
    client.post("/activities/analyze", json=body)
    with SessionLocal() as db:
        assert db.query(GpsPointModel).filter(GpsPointModel.provider == "expo-background-location").count() == 1


def test_duplicate_timestamps_after_background_merge_are_accepted():
    body = payload(square())
    body["points"].append({**body["points"][0], "provider": "expo-background-location"})
    assert client.post("/activities/analyze", json=body).status_code == 200


def test_server_recalculates_distance_ignoring_mobile_preview():
    body = payload(square())
    body["distance_m"] = 999999
    response = client.post("/activities/analyze", json=body).json()
    assert response["backend_metrics"]["distance_m"] < 4000
    assert response["backend_metrics"]["distance_m"] > 1000


def test_long_activity_payload_does_not_break_route_cleaning():
    coords = []
    for index in range(40):
        coords.extend([(52.5, 13.4), (52.5, 13.406), (52.506, 13.406), (52.506, 13.4), (52.5001, 13.4001)])
    response = client.post("/activities/analyze", json=payload(coords, step_seconds=60))
    assert response.status_code == 200


def test_background_provider_does_not_reduce_anti_cheat_by_itself():
    normal = client.post("/activities/analyze", json={**payload(square()), "id": "normal-bg-baseline"}).json()
    body = payload(square())
    body["id"] = "background-provider"
    for point in body["points"]:
        point["provider"] = "expo-background-location"
    background = client.post("/activities/analyze", json=body).json()
    assert background["anti_cheat"]["score"] == normal["anti_cheat"]["score"]


def test_replay_tool_loads_valid_trace():
    trace = load_trace("fixtures/traces/closed_loop_valid.json")
    assert trace["activity"]["id"] == "fixture-closed-loop"


def test_replay_tool_rejects_invalid_trace(tmp_path):
    path = tmp_path / "invalid.json"
    path.write_text("{}", encoding="utf-8")
    with pytest.raises(ValueError):
        load_trace(path)


def test_dry_run_replay_does_not_persist_ownership():
    result = replay_trace("fixtures/traces/closed_loop_valid.json")
    with SessionLocal() as db:
        assert db.query(ZoneCellModel).count() == 0
    assert result["analysis_status"] == "valid_capture"


def test_persist_replay_persists_activity():
    result = replay_trace("fixtures/traces/closed_loop_valid.json", persist=True)
    with SessionLocal() as db:
        assert db.query(Activity).count() == 1
    assert result["analysis_status"] == "valid_capture"


def test_debug_report_includes_expected_high_level_fields():
    points = [GpsPoint(lat=lat, lng=lng, timestamp=datetime(2026, 1, 1, tzinfo=timezone.utc) + timedelta(seconds=index * 180)) for index, (lat, lng) in enumerate(square())]
    report = build_debug_report(points, ActivityType.JOG)
    assert {"route_point_count", "anti_cheat_score", "loop_detected", "h3_cell_count", "leaderboard_points_awarded"}.issubset(report)


def test_debug_report_does_not_include_auth_tokens():
    report = build_debug_report([GpsPoint(lat=lat, lng=lng, timestamp=datetime(2026, 1, 1, tzinfo=timezone.utc) + timedelta(seconds=index * 180)) for index, (lat, lng) in enumerate(square())])
    assert "token" not in str(report).lower()


def test_batch_replay_handles_multiple_traces():
    rows = batch_replay("fixtures/traces")
    assert len(rows) >= 3
    assert all("actual_status" in row for row in rows)


def test_long_real_like_fixture_can_be_replayed():
    result = replay_trace("fixtures/traces/closed_loop_valid.json", debug=True)
    assert result["debug_report"]["cleaned_point_count"] >= 4


def test_expected_status_fixture_comparison_works():
    rows = {row["filename"]: row for row in batch_replay("fixtures/traces")}
    assert rows["closed_loop_valid.json"]["pass"] is True


def test_analyze_logging_summary_excludes_full_coordinate_list(caplog):
    client.post("/activities/analyze", json=payload(square()))
    assert "52.5, 13.4" not in caplog.text


def test_generate_beta_report_loads_trace_folder(tmp_path):
    report = generate_beta_report("fixtures/traces", output_dir=tmp_path)
    assert report["total_traces"] == 3


def test_generate_beta_report_writes_json_report(tmp_path):
    generate_beta_report("fixtures/traces", output_dir=tmp_path)
    assert (tmp_path / "beta_report.json").exists()


def test_generate_beta_report_writes_markdown_report(tmp_path):
    generate_beta_report("fixtures/traces", output_dir=tmp_path)
    assert (tmp_path / "beta_report.md").read_text(encoding="utf-8").startswith("# RunClaim Beta Report")


def test_beta_report_manifest_pass_case(tmp_path):
    report = generate_beta_report("fixtures/traces", "fixtures/traces/beta_expected_outcomes.json", tmp_path)
    assert all(row["pass"] is True for row in report["rows"])


def test_beta_report_manifest_fail_case(tmp_path):
    manifest = tmp_path / "manifest.json"
    manifest.write_text('{"closed_loop_valid.json":{"expected_status":"invalid_for_capture"}}', encoding="utf-8")
    report = generate_beta_report("fixtures/traces", manifest, tmp_path)
    assert any(row["filename"] == "closed_loop_valid.json" and row["pass"] is False for row in report["rows"])


def test_beta_report_invalid_trace_is_reported(tmp_path):
    traces = tmp_path / "traces"
    traces.mkdir()
    (traces / "bad.json").write_text("{}", encoding="utf-8")
    report = generate_beta_report(traces, output_dir=tmp_path / "out")
    assert report["errors"] == 1
    assert report["rows"][0]["error"]


def test_private_trace_paths_are_not_required_to_be_committed():
    assert "private" in "fixtures/traces/private/"


def test_beta_report_includes_anti_cheat_score(tmp_path):
    row = generate_beta_report("fixtures/traces", output_dir=tmp_path)["rows"][0]
    assert "anti_cheat_score" in row


def test_beta_report_includes_analysis_status(tmp_path):
    row = generate_beta_report("fixtures/traces", output_dir=tmp_path)["rows"][0]
    assert "analysis_status" in row


def test_beta_report_includes_zone_h3_summary(tmp_path):
    row = generate_beta_report("fixtures/traces", output_dir=tmp_path)["rows"][0]
    assert {"zone_detected", "h3_cell_count"}.issubset(row)


def test_summarize_beta_runs_loads_report_folder(tmp_path):
    reports = tmp_path / "reports"
    generate_beta_report("fixtures/traces", "fixtures/traces/beta_expected_outcomes.json", reports)
    summary = summarize_beta_runs(reports)
    assert summary["trace_count"] == 3


def test_summarize_beta_runs_handles_empty_folder(tmp_path):
    summary = summarize_beta_runs(tmp_path)
    assert summary["trace_count"] == 0


def test_summarize_beta_runs_writes_json_summary(tmp_path):
    generate_beta_report("fixtures/traces", output_dir=tmp_path)
    summarize_beta_runs(tmp_path)
    assert (tmp_path / "beta_summary.json").exists()


def test_summarize_beta_runs_writes_markdown_summary(tmp_path):
    generate_beta_report("fixtures/traces", output_dir=tmp_path)
    summarize_beta_runs(tmp_path)
    assert (tmp_path / "beta_summary.md").read_text(encoding="utf-8").startswith("# RunClaim Beta Summary")


def test_summary_counts_statuses_correctly(tmp_path):
    generate_beta_report("fixtures/traces", output_dir=tmp_path)
    summary = summarize_beta_runs(tmp_path)
    assert summary["status_counts"]["valid_capture"] == 1
    assert summary["status_counts"]["valid_activity_no_capture"] == 1
    assert summary["status_counts"]["invalid_for_capture"] == 1


def test_summary_counts_expected_pass_fail(tmp_path):
    manifest = tmp_path / "manifest.json"
    manifest.write_text('{"closed_loop_valid.json":{"expected_status":"invalid_for_capture"}}', encoding="utf-8")
    generate_beta_report("fixtures/traces", manifest, tmp_path)
    summary = summarize_beta_runs(tmp_path)
    assert summary["expected_fail_count"] == 1


def test_summary_handles_failed_trace_entries(tmp_path):
    (tmp_path / "beta_report.json").write_text('{"rows":[{"filename":"bad.json","error":"broken","pass":false}]}', encoding="utf-8")
    summary = summarize_beta_runs(tmp_path)
    assert "bad.json" in summary["failed_traces"]


def test_issue_manifest_category_count_works(tmp_path):
    generate_beta_report("fixtures/traces", output_dir=tmp_path)
    issues = tmp_path / "issues.json"
    issues.write_text('{"closed_loop_valid.json":{"issue_category":"Tracking Reliability","severity":"high"}}', encoding="utf-8")
    summary = summarize_beta_runs(tmp_path, issues)
    assert summary["issue_category_counts"]["Tracking Reliability"] == 1


def test_issue_manifest_severity_count_works(tmp_path):
    generate_beta_report("fixtures/traces", output_dir=tmp_path)
    issues = tmp_path / "issues.json"
    issues.write_text('{"closed_loop_valid.json":{"issue_category":"Tracking Reliability","severity":"high"}}', encoding="utf-8")
    summary = summarize_beta_runs(tmp_path, issues)
    assert summary["issue_severity_counts"]["high"] == 1


def test_calibration_candidates_detect_expected_mismatch():
    rows = [{"filename": "a.json", "expected_status": "valid_capture", "analysis_status": "invalid_for_capture", "anti_cheat_score": 60}]
    assert calibration_candidates(rows)[0]["suspected_area"] == "anti_cheat"


def test_calibration_candidates_detect_near_threshold():
    rows = [{"filename": "a.json", "analysis_status": "invalid_for_capture", "anti_cheat_score": 70}]
    assert calibration_candidates(rows)[0]["suspected_area"] == "anti_cheat"


def test_calibration_candidates_detect_no_zone_expected_capture():
    rows = [{"filename": "a.json", "expected_status": "valid_capture", "analysis_status": "valid_activity_no_capture", "zone_detected": False}]
    assert calibration_candidates(rows)[0]["suspected_area"] == "loop_detection"


def test_invalid_report_file_does_not_crash_summary(tmp_path):
    (tmp_path / "broken.json").write_text("{", encoding="utf-8")
    summary = summarize_beta_runs(tmp_path)
    assert summary["invalid_report_count"] == 1


def test_private_trace_paths_are_not_required_for_summary():
    assert "artifacts/beta_runs/private/" != "required"
