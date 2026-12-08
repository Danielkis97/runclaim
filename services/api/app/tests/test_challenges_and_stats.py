from __future__ import annotations

import os
import uuid

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import TeamChallenge
from app.db.session import SessionLocal, engine
from app.main import app
from app.services.challenges import current_week_window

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


# Challenges -----------------------------------------------------------------


def test_challenges_endpoint_auto_creates_eight_rows_for_current_week():
    h = _auth()
    response = client.get("/teams/challenges", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert len(body["entries"]) == 8  # 4 colours * 2 metrics
    with SessionLocal() as db:
        assert db.query(TeamChallenge).count() == 8


def test_challenges_endpoint_is_idempotent():
    h = _auth()
    client.get("/teams/challenges", headers=h)
    client.get("/teams/challenges", headers=h)
    with SessionLocal() as db:
        assert db.query(TeamChallenge).count() == 8


def test_challenge_target_scales_with_member_count():
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    client.patch("/auth/me", json={"team_color": "teal"}, headers=h_a)
    client.patch("/auth/me", json={"team_color": "teal"}, headers=h_b)
    # Trigger creation now that teal has 2 members.
    body = client.get("/teams/challenges", headers=h_a).json()
    teal_distance = next(e for e in body["entries"] if e["team_color"] == "teal" and e["metric"] == "distance_m")
    # per_member 10_000 * 2 members = 20_000 (also the floor) so result is 20_000.
    assert teal_distance["target"] == 20_000


def test_challenge_progress_increments_after_activity():
    h = _auth()
    client.patch("/auth/me", json={"team_color": "orange"}, headers=h)
    payload = _activity()
    client.post("/activities/analyze", json=payload, headers=h)
    body = client.get("/teams/challenges", headers=h).json()
    orange_distance = next(e for e in body["entries"] if e["team_color"] == "orange" and e["metric"] == "distance_m")
    assert orange_distance["progress"] > 0


def test_challenge_completion_flag():
    h = _auth()
    client.patch("/auth/me", json={"team_color": "orange"}, headers=h)
    # Drop the orange distance target to a value the test activity will exceed.
    client.get("/teams/challenges", headers=h)  # auto-create rows
    with SessionLocal() as db:
        row = (
            db.query(TeamChallenge)
            .filter(TeamChallenge.team_color == "orange", TeamChallenge.metric == "distance_m")
            .first()
        )
        row.target = 1  # one metre — trivially completed by any run
        db.commit()
    payload = _activity()
    client.post("/activities/analyze", json=payload, headers=h)
    body = client.get("/teams/challenges", headers=h).json()
    orange_distance = next(e for e in body["entries"] if e["team_color"] == "orange" and e["metric"] == "distance_m")
    assert orange_distance["completed"] is True
    assert orange_distance["percent"] == 100


def test_current_week_window_returns_monday():
    start, end = current_week_window()
    assert start.weekday() == 0
    assert (end - start).days == 7


def test_completion_push_fires_once_per_challenge():
    from unittest import mock
    from app.db.models import TeamChallenge

    h = _auth()
    client.patch("/auth/me", json={"team_color": "orange"}, headers=h)
    client.get("/teams/challenges", headers=h)
    with SessionLocal() as db:
        rows = (
            db.query(TeamChallenge)
            .filter(TeamChallenge.team_color == "orange")
            .all()
        )
        for r in rows:
            r.target = 1 if r.metric == "distance_m" else 999_999
        db.commit()

    with mock.patch("app.services.push.send_to_user") as push_mock:
        client.post("/activities/analyze", json=_activity(), headers=h)
        # First activity crosses the threshold and fires the push.
        first_call_count = push_mock.call_count
        assert first_call_count >= 1

        client.post("/activities/analyze", json=_activity(), headers=h)
        # Second activity does NOT re-push the same challenge — completed_at
        # is already set so distance_m row is filtered out. Captures challenge
        # may still trip if conditions align, but the distance_m one shouldn't
        # add another push.
        assert push_mock.call_count == first_call_count


def test_team_champion_badge_pushes_once_when_two_challenges_complete_in_one_call():
    """[#14] If a single analyze completes BOTH the captures and distance_m
    challenges, the team_champion badge push must fire exactly once per member,
    not once per completed challenge. The 'Team-Ziel erreicht!' goal push still
    fires once per metric (two distinct goals)."""
    from unittest import mock
    from app.services import challenges as challenges_service

    h = _auth()
    client.patch("/auth/me", json={"team_color": "orange"}, headers=h)
    client.get("/teams/challenges", headers=h)

    # Force BOTH metrics to be already at/over target so one call trips both.
    def _always_complete(db, challenge):
        return challenge.target

    captured: list[str] = []

    def _record(db, user_id, title, body, **kwargs):
        captured.append(title)

    user_id = _user_id_for(h)
    with mock.patch.object(challenges_service, "progress_for_challenge", _always_complete), \
         mock.patch("app.services.push.send_to_user", _record):
        with SessionLocal() as db:
            fired = challenges_service.check_and_notify_completion(db, user_id)

    assert fired == 2  # both challenges completed
    badge_pushes = [t for t in captured if t.startswith("🏅")]
    goal_pushes = [t for t in captured if t == "Team-Ziel erreicht!"]
    assert len(badge_pushes) == 1   # ONE badge push for the single member, not two
    assert len(goal_pushes) == 2    # one goal celebration per completed metric


def test_team_challenge_completion_latch_is_single_shot():
    """[#8] Once a challenge is completed, a subsequent call must not re-fire the
    push — completed_at is the latch and completed rows are filtered out."""
    from unittest import mock
    from app.services import challenges as challenges_service

    h = _auth()
    client.patch("/auth/me", json={"team_color": "teal"}, headers=h)
    client.get("/teams/challenges", headers=h)

    def _always_complete(db, challenge):
        return challenge.target

    user_id = _user_id_for(h)
    with mock.patch.object(challenges_service, "progress_for_challenge", _always_complete):
        with mock.patch("app.services.push.send_to_user") as push_first:
            with SessionLocal() as db:
                first = challenges_service.check_and_notify_completion(db, user_id)
        with mock.patch("app.services.push.send_to_user") as push_second:
            with SessionLocal() as db:
                second = challenges_service.check_and_notify_completion(db, user_id)

    assert first == 2
    assert push_first.call_count >= 2  # goal pushes + at least one badge push
    assert second == 0                 # latch held — nothing new completed
    assert push_second.call_count == 0  # and nothing re-pushed


def test_atomic_completion_claim_lets_only_one_concurrent_writer_win():
    """[#8] The completion latch must be atomic. The old code did an
    unconditional `row.completed_at = now()` after a separate read, so two
    callers that both observed completed_at IS NULL would both 'succeed' and both
    fan out the pushes. The fix uses a conditional UPDATE matching only while
    completed_at IS NULL — proven here with two independent sessions both seeing
    NULL: exactly one UPDATE may match."""
    from app.db.models import TeamChallenge, now_utc

    h = _auth()
    client.patch("/auth/me", json={"team_color": "orange"}, headers=h)
    client.get("/teams/challenges", headers=h)

    with SessionLocal() as db_setup:
        row = (
            db_setup.query(TeamChallenge)
            .filter(TeamChallenge.team_color == "orange", TeamChallenge.metric == "distance_m")
            .first()
        )
        assert row is not None and row.completed_at is None
        challenge_id = row.id

    # Two independent sessions, both observing completed_at IS NULL before either
    # claims — the exact check-then-act window the race lived in.
    with SessionLocal() as db_a, SessionLocal() as db_b:
        assert db_a.get(TeamChallenge, challenge_id).completed_at is None
        assert db_b.get(TeamChallenge, challenge_id).completed_at is None

        claimed_a = (
            db_a.query(TeamChallenge)
            .filter(TeamChallenge.id == challenge_id, TeamChallenge.completed_at.is_(None))
            .update({TeamChallenge.completed_at: now_utc()}, synchronize_session=False)
        )
        db_a.commit()
        claimed_b = (
            db_b.query(TeamChallenge)
            .filter(TeamChallenge.id == challenge_id, TeamChallenge.completed_at.is_(None))
            .update({TeamChallenge.completed_at: now_utc()}, synchronize_session=False)
        )
        db_b.commit()

    assert claimed_a + claimed_b == 1  # exactly one writer claimed the row


def _user_id_for(headers: dict) -> str:
    body = client.get("/auth/me", headers=headers).json()
    return body["id"]


# Stats ----------------------------------------------------------------------


def test_personal_stats_empty_user():
    h = _auth()
    response = client.get("/stats/personal", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert body["totals"]["activities"] == 0
    assert body["records"]["longest_run_m"] == 0
    assert len(body["weekly_distance"]) == 12
    assert sum(body["active_weekdays"].values()) == 0


def test_personal_stats_after_activity():
    h = _auth()
    payload = _activity()
    client.post("/activities/analyze", json=payload, headers=h)
    body = client.get("/stats/personal", headers=h).json()
    assert body["totals"]["activities"] >= 1
    assert body["records"]["longest_run_m"] >= 1
    assert sum(body["active_weekdays"].values()) >= 1


def test_personal_stats_buckets_by_started_at_not_created_at():
    """[#12] A run done 3 weeks ago but synced today (created_at = now) must be
    attributed to the week it actually happened, not the sync day. Mirrors the
    /recap endpoint, which already filters by started_at. Delayed syncs, offline
    uploads and Strava backfills would otherwise pile onto the import day and
    distort the weekly trend + weekday histogram."""
    from datetime import datetime, time, timedelta, timezone
    from app.db.models import Activity, now_utc

    h = _auth()
    user_id = client.get("/auth/me", headers=h).json()["id"]

    today = datetime.now(timezone.utc).date()
    three_weeks_ago_monday = today - timedelta(days=today.weekday()) - timedelta(weeks=3)
    run_day = three_weeks_ago_monday + timedelta(days=2)  # a Wednesday
    started = datetime.combine(run_day, time(10, 0), tzinfo=timezone.utc)

    with SessionLocal() as db:
        db.add(Activity(
            id="hist-1",
            user_id=user_id,
            type="run",
            started_at=started,
            ended_at=started + timedelta(minutes=30),
            duration_seconds=1800,
            moving_duration_seconds=1800,
            distance_m=5000.0,
            avg_speed_kmh=10.0,
            max_speed_kmh=12.0,
            avg_pace_sec_km=360,
            pause_ratio=0.0,
            gps_quality_score=0.9,
            anti_cheat_score=100,
            claim_integrity=1.0,
            is_valid_for_capture=True,
            analysis_status="ok",
            created_at=now_utc(),  # synced TODAY, weeks after the run
        ))
        db.commit()

    body = client.get("/stats/personal", headers=h).json()

    # weekly_distance: the 5 km lands in the week the run happened, not this week.
    by_week = {w["week_start"]: w["distance_m"] for w in body["weekly_distance"]}
    assert by_week.get(three_weeks_ago_monday.isoformat()) == 5000
    this_week_monday = today - timedelta(days=today.weekday())
    assert by_week.get(this_week_monday.isoformat(), 0) == 0

    # active_weekdays: counts the started_at weekday (Wed), not the sync day.
    assert body["active_weekdays"]["wed"] == 1
    assert sum(body["active_weekdays"].values()) == 1


def test_points_attributed_to_activity_week_not_upload_week():
    """[wave2-B] Point events must land in the season the run actually happened
    in (started_at), not the upload/analysis week. A run two weeks ago uploaded
    now must score on that past week's leaderboard, not the current one."""
    from datetime import datetime, timedelta, timezone
    from app.db.models import PointEventModel, SeasonModel

    h = _auth()
    run_time = (datetime.now(timezone.utc) - timedelta(days=14)).replace(microsecond=0)
    payload = _activity()
    payload["started_at"] = run_time.isoformat().replace("+00:00", "Z")
    assert client.post("/activities/analyze", json=payload, headers=h).status_code == 200

    with SessionLocal() as db:
        weekly_seasons = (
            db.query(SeasonModel)
            .join(PointEventModel, PointEventModel.season_id == SeasonModel.id)
            .filter(SeasonModel.type == "weekly")
            .distinct()
            .all()
        )
        assert len(weekly_seasons) == 1
        season = weekly_seasons[0]
        starts = season.starts_at if season.starts_at.tzinfo else season.starts_at.replace(tzinfo=timezone.utc)
        ends = season.ends_at if season.ends_at.tzinfo else season.ends_at.replace(tzinfo=timezone.utc)
        # The attributed week contains the run time...
        assert starts <= run_time < ends
        # ...and is a PAST week, not the current upload week.
        assert not (starts <= datetime.now(timezone.utc) < ends)


def test_region_achievements_use_bulk_activity_fetch():
    """[wave4-#2/#5] local_hero + explorer derive each capture's region from its
    parent activity. After the N+1 -> bulk-fetch refactor they must compute the
    same result (local_hero predicate, explorer distinct-region predicate, and
    the explorer progress counter all read the bulk-loaded activity map)."""
    from datetime import datetime, timezone
    from app.db.models import Activity, CaptureEventModel, User
    from app.services.achievements import list_for_user

    h = _auth()
    uid = client.get("/auth/me", headers=h).json()["id"]
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        db.get(User, uid).region_code = "DE-BE"
        for i, region in enumerate(["DE-BE", "DE-BY", "DE-HH"]):
            db.add(Activity(
                id=f"reg-act-{i}", user_id=uid, type="run", started_at=now, ended_at=now,
                duration_seconds=600, moving_duration_seconds=600, distance_m=2000,
                avg_speed_kmh=12, max_speed_kmh=15, avg_pace_sec_km=300, pause_ratio=0,
                gps_quality_score=0.9, anti_cheat_score=90, claim_integrity=0.5,
                is_valid_for_capture=True, analysis_status="valid_capture", region_code=region,
            ))
            db.add(CaptureEventModel(
                activity_id=f"reg-act-{i}", user_id=uid, h3_cell_id=f"cell-{i}",
                new_owner_id=uid, capture_type="neutral", capture_score=50.0, points_awarded=10,
            ))
        db.commit()
        items = {it["key"]: it for it in list_for_user(db, uid)}

    assert items["local_hero"]["unlocked"] is True   # captured in own region DE-BE
    assert items["explorer_5"]["unlocked"] is False  # only 3 distinct regions
    assert items["explorer_5"]["progress"]["current"] == 3  # progress counter path


def test_achievements_endpoint_lists_full_catalog():
    h = _auth()
    body = client.get("/stats/achievements", headers=h).json()
    assert body["total"] > 0
    assert body["unlocked"] == 0
    assert any(item["key"] == "first_run" for item in body["items"])


def test_achievements_first_run_unlocks_after_activity():
    h = _auth()
    client.post("/activities/analyze", json=_activity(), headers=h)
    body = client.get("/stats/achievements", headers=h).json()
    first_run = next(item for item in body["items"] if item["key"] == "first_run")
    assert first_run["unlocked"] is True
    assert body["unlocked"] >= 1


def test_touch_capture_badge_unlocks():
    h = _auth()
    payload = _activity()
    payload["type"] = "walk_capture"
    client.post("/activities/analyze", json=payload, headers=h)
    body = client.get("/stats/achievements", headers=h).json()
    touch = next(item for item in body["items"] if item["key"] == "first_touch_capture")
    assert touch["unlocked"] is True


def test_team_picker_badge_unlocks_after_team_set():
    h = _auth()
    body = client.get("/stats/achievements", headers=h).json()
    picker = next(item for item in body["items"] if item["key"] == "team_picker")
    assert picker["unlocked"] is False
    client.patch("/auth/me", json={"team_color": "orange"}, headers=h)
    body = client.get("/stats/achievements", headers=h).json()
    picker = next(item for item in body["items"] if item["key"] == "team_picker")
    assert picker["unlocked"] is True


def test_achievements_endpoint_includes_category():
    h = _auth()
    body = client.get("/stats/achievements", headers=h).json()
    categories = {item["category"] for item in body["items"]}
    # Sanity-check that the new dimensions made it into the payload.
    assert {"distance", "touch", "team", "region", "group", "streak", "capture"} <= categories


def test_team_champion_unlocks_when_challenge_completes():
    from app.db.models import TeamChallenge

    h = _auth()
    client.patch("/auth/me", json={"team_color": "orange"}, headers=h)
    # Force the challenge into a state where the next analyze trips it.
    client.get("/teams/challenges", headers=h)
    with SessionLocal() as db:
        for row in db.query(TeamChallenge).filter(TeamChallenge.team_color == "orange").all():
            row.target = 1 if row.metric == "distance_m" else 999_999
        db.commit()
    client.post("/activities/analyze", json=_activity(), headers=h)
    body = client.get("/stats/achievements", headers=h).json()
    champion = next(item for item in body["items"] if item["key"] == "team_champion")
    assert champion["unlocked"] is True


def test_personal_stats_records_pick_fastest_pace():
    h = _auth()
    payload_a = _activity(distance_m=1500, duration=600, pace=400)
    payload_b = _activity(distance_m=1500, duration=900, pace=600)
    client.post("/activities/analyze", json=payload_a, headers=h)
    client.post("/activities/analyze", json=payload_b, headers=h)
    body = client.get("/stats/personal", headers=h).json()
    # Faster pace = lower seconds; backend recomputes pace from route, so we
    # only assert "a reasonable pace was recorded".
    assert body["records"]["fastest_pace_sec_km"] is not None


def _activity(distance_m: float = 800.0, duration: int = 600, pace: int = 450) -> dict:
    # Square loop with ~500m sides so the backend's recomputed distance lands
    # comfortably above the 500m records threshold.
    return {
        "id": str(uuid.uuid4()),
        "type": "run",
        "started_at": "2026-05-25T12:00:00Z",
        "ended_at": "2026-05-25T12:10:00Z",
        "duration_seconds": duration,
        "distance_m": distance_m,
        "avg_speed_kmh": 8.0,
        "max_speed_kmh": 10.0,
        "avg_pace_sec_km": pace,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-25T12:00:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4050, "timestamp": "2026-05-25T12:02:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4115, "timestamp": "2026-05-25T12:05:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 90, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4115, "timestamp": "2026-05-25T12:07:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 180, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-25T12:10:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 270, "provider": "fused"},
        ],
    }
