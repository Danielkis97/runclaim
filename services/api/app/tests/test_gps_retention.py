from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, GpsPointModel, User
from app.db.session import SessionLocal, engine
from app.main import app
from app.tools.prune_gps import prune

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _register(email: str, username: str = "user") -> str:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"]


def _seed(user_id: str, activity_id: str, point_ages_days: list[int]) -> None:
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        db.add(
            Activity(
                id=activity_id,
                user_id=user_id,
                type="jog",
                started_at=now,
                ended_at=now,
                duration_seconds=60,
                moving_duration_seconds=60,
                distance_m=100,
                avg_speed_kmh=5,
                max_speed_kmh=8,
                avg_pace_sec_km=720,
                pause_ratio=0,
                gps_quality_score=0.9,
                anti_cheat_score=90,
                claim_integrity=0.5,
                is_valid_for_capture=True,
                analysis_status="valid_capture",
            )
        )
        for age in point_ages_days:
            db.add(
                GpsPointModel(
                    activity_id=activity_id,
                    lat=52.5,
                    lng=13.4,
                    timestamp=now - timedelta(days=age),
                )
            )
        db.commit()


def test_prune_deletes_points_older_than_retention_window():
    user_id = _register("ret@example.com", "retuser")
    with SessionLocal() as db:
        user = db.get(User, user_id)
        user.gps_retention_days = 30
        db.commit()
    _seed(user_id, "act-1", [1, 10, 45, 100])
    result = prune()
    assert result["points_deleted"] == 2
    with SessionLocal() as db:
        remaining = db.query(GpsPointModel).count()
    assert remaining == 2


def test_prune_keeps_points_when_retention_is_null():
    user_id = _register("keep@example.com", "keepuser")
    _seed(user_id, "act-2", [1, 100, 1000])
    result = prune()
    assert result["points_deleted"] == 0
    assert result["users_opted_out"] == 1


def test_dry_run_does_not_delete():
    user_id = _register("dry@example.com", "dryuser")
    with SessionLocal() as db:
        user = db.get(User, user_id)
        user.gps_retention_days = 7
        db.commit()
    _seed(user_id, "act-3", [1, 100])
    result = prune(dry_run=True)
    assert result["points_deleted"] == 1
    with SessionLocal() as db:
        assert db.query(GpsPointModel).count() == 2


def test_patch_me_sets_retention_days():
    body = client.post(
        "/auth/register",
        json={"email": "set@example.com", "username": "setuser", "password": "password123", "age_confirmed": True},
    ).json()
    h = {"Authorization": f"Bearer {body['access_token']}"}
    response = client.patch("/auth/me", json={"gps_retention_days": 90}, headers=h)
    assert response.status_code == 200
    assert response.json()["gps_retention_days"] == 90


def test_patch_me_rejects_retention_below_seven_days():
    body = client.post(
        "/auth/register",
        json={"email": "tiny@example.com", "username": "tinyuser", "password": "password123", "age_confirmed": True},
    ).json()
    h = {"Authorization": f"Bearer {body['access_token']}"}
    response = client.patch("/auth/me", json={"gps_retention_days": 1}, headers=h)
    assert response.status_code == 422
