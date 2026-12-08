from __future__ import annotations

import os
from datetime import date, datetime, time, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import PlannedWorkout, PushToken, now_utc
from app.db.session import SessionLocal, engine
from app.main import app
from app.services.reminders import run_reminders

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    os.environ["PUSH_BACKEND"] = "console"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _register(email: str = "alice@example.com", username: str = "alice") -> tuple[str, dict]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _seed_token(db, user_id: str) -> None:
    db.add(PushToken(
        user_id=user_id,
        expo_token=f"ExponentPushToken[{user_id}]",
        platform="ios",
        created_at=now_utc(),
        last_seen_at=now_utc(),
    ))
    db.commit()


def test_week_default_returns_current_monday():
    _, h = _register()
    body = client.get("/planner/week", headers=h).json()
    today = datetime.now(timezone.utc).date()
    monday = today - timedelta(days=today.weekday())
    assert body["week_start"] == monday.isoformat()
    assert len(body["days"]) == 7
    assert all(d["plan"] is None for d in body["days"])


def test_upsert_and_fetch_plan():
    _, h = _register()
    target = date(2026, 6, 1)  # a Monday
    response = client.put(
        "/planner/day",
        json={
            "scheduled_date": target.isoformat(),
            "workout_type": "tempo",
            "target_distance_m": 8000,
            "target_pace_sec_km": 280,
            "note": "5x1km tempo blocks",
        },
        headers=h,
    )
    assert response.status_code == 200
    assert response.json()["workout_type"] == "tempo"

    body = client.get(f"/planner/week?start={target.isoformat()}", headers=h).json()
    monday = body["days"][0]
    assert monday["plan"] is not None
    assert monday["plan"]["target_distance_m"] == 8000
    assert monday["plan"]["note"] == "5x1km tempo blocks"


def test_upsert_replaces_same_day():
    _, h = _register()
    target = date(2026, 6, 2)
    client.put("/planner/day", json={"scheduled_date": target.isoformat(), "workout_type": "easy"}, headers=h)
    response = client.put(
        "/planner/day",
        json={"scheduled_date": target.isoformat(), "workout_type": "long", "target_distance_m": 20000},
        headers=h,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["workout_type"] == "long"
    assert body["target_distance_m"] == 20000


def test_invalid_workout_type_rejected():
    _, h = _register()
    response = client.put(
        "/planner/day",
        json={"scheduled_date": "2026-06-01", "workout_type": "marathon-prep"},
        headers=h,
    )
    assert response.status_code == 400


def test_delete_plan():
    _, h = _register()
    response = client.put(
        "/planner/day",
        json={"scheduled_date": "2026-06-03", "workout_type": "intervals"},
        headers=h,
    )
    plan_id = response.json()["id"]
    response = client.delete(f"/planner/day/{plan_id}", headers=h)
    assert response.status_code == 204
    # Re-fetch — should be gone.
    body = client.get("/planner/week?start=2026-06-01", headers=h).json()
    assert all(d["plan"] is None for d in body["days"])


def test_delete_other_users_plan_404():
    _, h_a = _register()
    _, h_b = _register("b@example.com", "bob")
    response = client.put("/planner/day", json={"scheduled_date": "2026-06-04", "workout_type": "easy"}, headers=h_a)
    plan_id = response.json()["id"]
    response = client.delete(f"/planner/day/{plan_id}", headers=h_b)
    assert response.status_code == 404


def test_morning_reminder_pushes_planned_workout():
    user_id, h = _register()
    today = datetime.now(timezone.utc).date()
    client.put(
        "/planner/day",
        json={"scheduled_date": today.isoformat(), "workout_type": "tempo", "target_distance_m": 8000},
        headers=h,
    )
    with SessionLocal() as db:
        _seed_token(db, user_id)

    morning = datetime.combine(today, time(8, 0), tzinfo=timezone.utc)
    with SessionLocal() as db:
        result = run_reminders(db, now=morning)
    assert result.plan_pushes >= 1


def test_morning_reminder_skips_rest_day():
    user_id, h = _register()
    today = datetime.now(timezone.utc).date()
    client.put(
        "/planner/day",
        json={"scheduled_date": today.isoformat(), "workout_type": "rest"},
        headers=h,
    )
    with SessionLocal() as db:
        _seed_token(db, user_id)

    morning = datetime.combine(today, time(8, 0), tzinfo=timezone.utc)
    with SessionLocal() as db:
        result = run_reminders(db, now=morning)
    assert result.plan_pushes == 0


def test_morning_reminder_dedupes_same_day():
    user_id, h = _register()
    today = datetime.now(timezone.utc).date()
    client.put(
        "/planner/day",
        json={"scheduled_date": today.isoformat(), "workout_type": "easy"},
        headers=h,
    )
    with SessionLocal() as db:
        _seed_token(db, user_id)

    morning = datetime.combine(today, time(8, 0), tzinfo=timezone.utc)
    with SessionLocal() as db:
        first = run_reminders(db, now=morning)
        second = run_reminders(db, now=morning + timedelta(minutes=30))
    assert first.plan_pushes >= 1
    assert second.plan_pushes == 0
