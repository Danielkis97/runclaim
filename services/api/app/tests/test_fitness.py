from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, CaptureEventModel, User
from app.db.session import SessionLocal, engine
from app.main import app
from app.services import fitness

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _auth(email: str = "fit@example.com", username: str = "fituser") -> tuple[dict, str]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}, body["user"]["id"]


def _add_activity(
    user_id: str,
    activity_id: str,
    distance_m: float,
    avg_pace_sec_km: int,
    started_at: datetime,
    activity_type: str = "jog",
    duration_seconds: int | None = None,
) -> None:
    duration = duration_seconds if duration_seconds is not None else int(distance_m / 1000 * avg_pace_sec_km)
    with SessionLocal() as db:
        db.add(
            Activity(
                id=activity_id,
                user_id=user_id,
                type=activity_type,
                started_at=started_at,
                ended_at=started_at + timedelta(seconds=duration),
                duration_seconds=duration,
                moving_duration_seconds=duration,
                distance_m=distance_m,
                avg_speed_kmh=3600 / max(avg_pace_sec_km, 1),
                max_speed_kmh=4000 / max(avg_pace_sec_km, 1),
                avg_pace_sec_km=avg_pace_sec_km,
                pause_ratio=0,
                gps_quality_score=0.9,
                anti_cheat_score=92,
                claim_integrity=0.5,
                is_valid_for_capture=True,
                analysis_status="valid_capture",
            )
        )
        db.commit()


# ---------- calories ----------


def test_calories_scale_with_weight_and_duration():
    base = Activity(
        id="x", user_id="u", type="run", started_at=datetime.now(timezone.utc),
        ended_at=None, duration_seconds=1800, moving_duration_seconds=1800,
        distance_m=5000, avg_speed_kmh=10, max_speed_kmh=12, avg_pace_sec_km=360,
        pause_ratio=0, gps_quality_score=0.9, anti_cheat_score=90, claim_integrity=0,
        is_valid_for_capture=True, analysis_status="valid_capture",
    )
    # MET(run)=9.8 * 70kg * 0.5h ≈ 343
    kcal_70 = fitness.estimate_calories(base, 70.0)
    # MET(run)=9.8 * 80kg * 0.5h ≈ 392
    kcal_80 = fitness.estimate_calories(base, 80.0)
    assert 320 <= kcal_70 <= 360
    assert kcal_80 > kcal_70


def test_calories_default_weight_when_none():
    base = Activity(
        id="x", user_id="u", type="walk", started_at=datetime.now(timezone.utc),
        ended_at=None, duration_seconds=3600, moving_duration_seconds=3600,
        distance_m=5000, avg_speed_kmh=5, max_speed_kmh=5, avg_pace_sec_km=720,
        pause_ratio=0, gps_quality_score=0.9, anti_cheat_score=90, claim_integrity=0,
        is_valid_for_capture=False, analysis_status="valid_activity_no_capture",
    )
    # MET(walk)=3.5 * 75kg(default) * 1h = 263
    kcal = fitness.estimate_calories(base, None)
    assert 250 <= kcal <= 280


# ---------- personal records ----------


def test_personal_records_picks_fastest_for_each_milestone():
    h, user_id = _auth()
    base = datetime.now(timezone.utc) - timedelta(days=3)
    _add_activity(user_id, "act-slow-5k", 6000, 360, base)  # 6:00/km
    _add_activity(user_id, "act-fast-5k", 5500, 300, base + timedelta(days=1))  # 5:00/km
    _add_activity(user_id, "act-10k", 10500, 330, base + timedelta(days=2))
    with SessionLocal() as db:
        records = fitness.personal_records(db, user_id)
    by_label = {r.label: r for r in records}
    assert by_label["1k"].activity_id == "act-fast-5k"  # 5:00/km wins
    assert by_label["5k"].activity_id == "act-fast-5k"
    assert by_label["10k"].activity_id == "act-10k"
    # No half_marathon entry — never covered the distance
    assert "half_marathon" not in by_label


def test_is_new_personal_record_flags_first_eligible_activity():
    h, user_id = _auth("pb@example.com", "pbuser")
    base = datetime.now(timezone.utc)
    _add_activity(user_id, "first-5k", 5500, 330, base)
    with SessionLocal() as db:
        activity = db.query(Activity).filter(Activity.id == "first-5k").first()
        new_records = fitness.is_new_personal_record(db, activity)
    assert "1k" in new_records
    assert "5k" in new_records


def test_is_new_personal_record_when_slower_returns_empty_for_that_milestone():
    h, user_id = _auth("slow@example.com", "slowuser")
    base = datetime.now(timezone.utc)
    _add_activity(user_id, "fast-5k", 5500, 300, base)
    _add_activity(user_id, "slow-5k", 5500, 360, base + timedelta(days=1))
    with SessionLocal() as db:
        slow = db.query(Activity).filter(Activity.id == "slow-5k").first()
        new_records = fitness.is_new_personal_record(db, slow)
    assert "5k" not in new_records


# ---------- streaks ----------


def test_streak_counts_consecutive_days_ending_today():
    h, user_id = _auth("streak@example.com", "streaker")
    today = datetime.now(timezone.utc).date()
    for offset in (0, 1, 2):
        _add_activity(
            user_id,
            f"act-{offset}",
            3000,
            360,
            datetime.combine(today - timedelta(days=offset), datetime.min.time(), timezone.utc),
        )
    with SessionLocal() as db:
        s = fitness.streak(db, user_id, today=today)
    assert s.current_days == 3
    assert s.longest_days == 3


def test_streak_breaks_when_gap_day():
    """With Streak-Insurance (0037): a single missing day in the current
    month is auto-bridged. So a gap of one day yields current=2, not 1.
    longest_days remains 1 because the runs aren't actually contiguous."""
    h, user_id = _auth("gap@example.com", "gapuser")
    today = datetime.now(timezone.utc).date()
    _add_activity(user_id, "today", 3000, 360, datetime.combine(today, datetime.min.time(), timezone.utc))
    _add_activity(user_id, "y2", 3000, 360, datetime.combine(today - timedelta(days=2), datetime.min.time(), timezone.utc))
    with SessionLocal() as db:
        s = fitness.streak(db, user_id, today=today)
    assert s.current_days == 2
    assert s.longest_days == 1


def test_streak_yesterday_only_still_counts():
    h, user_id = _auth("yest@example.com", "yestuser")
    today = datetime.now(timezone.utc).date()
    _add_activity(user_id, "yest", 3000, 360, datetime.combine(today - timedelta(days=1), datetime.min.time(), timezone.utc))
    with SessionLocal() as db:
        s = fitness.streak(db, user_id, today=today)
    # Yesterday is still alive — user hasn't run today yet but the streak
    # didn't break since today isn't over.
    assert s.current_days == 1


# ---------- weekly progress ----------


def test_weekly_progress_aggregates_only_this_week():
    h, user_id = _auth("week@example.com", "weeker")
    client.patch("/auth/me", json={"weekly_distance_goal_m": 20000, "weekly_run_count_goal": 3}, headers=h)
    today = datetime.now(timezone.utc).date()
    monday = today - timedelta(days=today.weekday())
    _add_activity(user_id, "this-week", 5000, 360, datetime.combine(monday, datetime.min.time(), timezone.utc))
    _add_activity(user_id, "last-week", 5000, 360, datetime.combine(monday - timedelta(days=2), datetime.min.time(), timezone.utc))
    with SessionLocal() as db:
        user = db.query(User).filter(User.id == user_id).first()
        progress = fitness.weekly_progress(db, user, today=today)
    assert progress.distance_m == 5000
    assert progress.run_count == 1
    assert progress.distance_goal_m == 20000


# ---------- routes ----------


def test_overview_endpoint_returns_all_fitness_widgets():
    h, user_id = _auth("ov@example.com", "ovuser")
    today = datetime.now(timezone.utc).date()
    _add_activity(user_id, "act-1", 6000, 320, datetime.combine(today, datetime.min.time(), tzinfo=timezone.utc))
    response = client.get("/fitness/me", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert "streak" in body
    assert body["streak"]["current_days"] >= 1
    assert "weekly_progress" in body
    assert "lifetime" in body
    assert body["lifetime"]["total_activities"] == 1
    assert any(r["label"] == "5k" for r in body["personal_records"])


def test_overview_requires_auth():
    assert client.get("/fitness/me").status_code == 401


def test_per_activity_calorie_estimate():
    h, user_id = _auth("cal@example.com", "caluser")
    client.patch("/auth/me", json={"weight_kg": 70.0}, headers=h)
    base = datetime.now(timezone.utc)
    _add_activity(user_id, f"{user_id}:calact", 5000, 360, base)
    response = client.get("/fitness/activities/calact/calories", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert body["weight_kg"] == 70.0
    assert body["kcal"] > 0


def test_new_records_endpoint_flags_first_5k():
    h, user_id = _auth("nr@example.com", "nruser")
    _add_activity(user_id, f"{user_id}:nrfast", 5500, 280, datetime.now(timezone.utc))
    response = client.get("/fitness/activities/nrfast/new-records", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert "1k" in body["new_records"]
    assert "5k" in body["new_records"]


def test_new_records_endpoint_isolated_per_user():
    h_a, user_a = _auth("nra@example.com", "nrauser")
    h_b, user_b = _auth("nrb@example.com", "nrbuser")
    _add_activity(user_a, f"{user_a}:secret", 5000, 360, datetime.now(timezone.utc))
    response = client.get("/fitness/activities/secret/new-records", headers=h_b)
    assert response.status_code == 404


def test_calorie_endpoint_404_for_other_user_activity():
    h_a, user_a = _auth("a@example.com", "calauser")
    h_b, user_b = _auth("b@example.com", "calbuser")
    _add_activity(user_a, f"{user_a}:secret", 5000, 360, datetime.now(timezone.utc))
    response = client.get("/fitness/activities/secret/calories", headers=h_b)
    assert response.status_code == 404


# ---------- achievements ----------


def test_achievements_lock_until_criteria_met():
    h, user_id = _auth("ach@example.com", "achuser")
    response = client.get("/fitness/me/achievements", headers=h)
    items = {a["key"]: a for a in response.json()["items"]}
    assert items["first_run"]["unlocked"] is False
    assert items["five_k"]["unlocked"] is False


def test_achievements_unlock_after_eligible_activity():
    h, user_id = _auth("unlock@example.com", "unlocker")
    _add_activity(user_id, "ach-5k", 5500, 280, datetime.now(timezone.utc))  # 4:40/km
    items = {a["key"]: a for a in client.get("/fitness/me/achievements", headers=h).json()["items"]}
    assert items["first_run"]["unlocked"]
    assert items["five_k"]["unlocked"]
    assert items["sub_five_min_km"]["unlocked"]
    assert items["ten_k"]["unlocked"] is False


def test_heatmap_groups_by_cell_with_capture_counts():
    h, user_id = _auth("heat@example.com", "heatuser")
    _add_activity(user_id, "act-heat", 3000, 360, datetime.now(timezone.utc))
    with SessionLocal() as db:
        # 3 captures on cell A, 1 capture on cell B
        for i in range(3):
            db.add(CaptureEventModel(
                activity_id="act-heat", user_id=user_id, h3_cell_id="cell-A",
                new_owner_id=user_id, capture_type="capture",
                capture_score=1.0, points_awarded=10,
            ))
        db.add(CaptureEventModel(
            activity_id="act-heat", user_id=user_id, h3_cell_id="cell-B",
            new_owner_id=user_id, capture_type="capture",
            capture_score=1.0, points_awarded=5,
        ))
        db.commit()
    body = client.get("/fitness/me/heatmap", headers=h).json()
    items = body["items"]
    assert items[0]["h3_cell_id"] == "cell-A"
    assert items[0]["capture_count"] == 3
    assert items[0]["total_points"] == 30
    assert items[0]["intensity"] == 1.0
    assert items[1]["h3_cell_id"] == "cell-B"
    assert items[1]["capture_count"] == 1
    assert items[1]["intensity"] == pytest.approx(1 / 3)
    assert body["max_capture_count"] == 3


def test_heatmap_isolates_per_user():
    h_a, user_a = _auth("ha@example.com", "heatauser")
    h_b, user_b = _auth("hb@example.com", "heatbuser")
    _add_activity(user_a, "act-a", 3000, 360, datetime.now(timezone.utc))
    _add_activity(user_b, "act-b", 3000, 360, datetime.now(timezone.utc))
    with SessionLocal() as db:
        db.add(CaptureEventModel(
            activity_id="act-a", user_id=user_a, h3_cell_id="shared-cell",
            new_owner_id=user_a, capture_type="capture",
            capture_score=1.0, points_awarded=10,
        ))
        db.add(CaptureEventModel(
            activity_id="act-b", user_id=user_b, h3_cell_id="shared-cell",
            new_owner_id=user_b, capture_type="capture",
            capture_score=1.0, points_awarded=10,
        ))
        db.commit()
    body_a = client.get("/fitness/me/heatmap", headers=h_a).json()
    body_b = client.get("/fitness/me/heatmap", headers=h_b).json()
    assert len(body_a["items"]) == 1
    assert len(body_b["items"]) == 1
    assert body_a["items"][0]["capture_count"] == 1


def test_capture_milestones_count_capture_events():
    h, user_id = _auth("cap@example.com", "capuser")
    _add_activity(user_id, "with-cap", 3000, 360, datetime.now(timezone.utc))
    with SessionLocal() as db:
        for i in range(11):
            db.add(CaptureEventModel(
                activity_id="with-cap",
                user_id=user_id,
                h3_cell_id=f"cell-{i}",
                new_owner_id=user_id,
                capture_type="capture",
                capture_score=1.0,
                points_awarded=10,
            ))
        db.commit()
    items = {a["key"]: a for a in client.get("/fitness/me/achievements", headers=h).json()["items"]}
    assert items["first_capture"]["unlocked"]
    assert items["ten_captures"]["unlocked"]
    assert items["fifty_captures"]["unlocked"] is False


# ---------- fitness profile fields ----------


def test_patch_me_sets_weight_height_birth_year():
    h, _ = _auth("p@example.com", "puser")
    response = client.patch("/auth/me", json={"weight_kg": 75.5, "height_cm": 180, "birth_year": 1990}, headers=h)
    assert response.status_code == 200
    body = response.json()
    assert body["weight_kg"] == 75.5
    assert body["height_cm"] == 180
    assert body["birth_year"] == 1990


def test_patch_me_rejects_implausible_weight():
    h, _ = _auth("bad@example.com", "baduser")
    assert client.patch("/auth/me", json={"weight_kg": 5}, headers=h).status_code == 422
    assert client.patch("/auth/me", json={"weight_kg": 500}, headers=h).status_code == 422


def test_patch_me_sets_weekly_goals():
    h, _ = _auth("goal@example.com", "goaluser")
    response = client.patch("/auth/me", json={"weekly_distance_goal_m": 30000, "weekly_run_count_goal": 4}, headers=h)
    assert response.status_code == 200
    assert response.json()["weekly_distance_goal_m"] == 30000
    assert response.json()["weekly_run_count_goal"] == 4
