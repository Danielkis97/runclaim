from __future__ import annotations

import os
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, GpsPointModel, User
from app.db.session import SessionLocal, engine
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _auth_headers(email: str = "list@example.com", username: str = "lister") -> tuple[dict[str, str], str]:
    body = client.post("/auth/register", json={"email": email, "username": username, "password": "password123", "age_confirmed": True}).json()
    return {"Authorization": f"Bearer {body['access_token']}"}, body["user"]["id"]


def _seed_activity(user_id: str, activity_id: str, distance_m: float = 1500.0, with_points: bool = False) -> None:
    with SessionLocal() as db:
        db.add(
            Activity(
                id=activity_id,
                user_id=user_id,
                type="jog",
                started_at=datetime(2026, 5, 24, 10, tzinfo=timezone.utc),
                ended_at=datetime(2026, 5, 24, 10, 30, tzinfo=timezone.utc),
                duration_seconds=1800,
                moving_duration_seconds=1700,
                distance_m=distance_m,
                avg_speed_kmh=10.0,
                max_speed_kmh=14.0,
                avg_pace_sec_km=360,
                pause_ratio=0.05,
                gps_quality_score=0.9,
                anti_cheat_score=92,
                claim_integrity=0.8,
                is_valid_for_capture=True,
                analysis_status="valid_capture",
            )
        )
        if with_points:
            for i in range(3):
                db.add(
                    GpsPointModel(
                        activity_id=activity_id,
                        lat=52.5 + i * 0.0001,
                        lng=13.4 + i * 0.0001,
                        timestamp=datetime(2026, 5, 24, 10, 0, i * 10, tzinfo=timezone.utc),
                    )
                )
        db.commit()


def test_list_activities_requires_auth():
    assert client.get("/activities").status_code == 401


def test_list_activities_returns_only_current_users():
    h, my_id = _auth_headers("me@example.com", "memyself")
    other, other_id = _auth_headers("other@example.com", "other")
    _seed_activity(my_id, f"{my_id}:mine-1")
    _seed_activity(other_id, f"{other_id}:other-1")
    body = client.get("/activities", headers=h).json()
    assert len(body["items"]) == 1
    assert body["items"][0]["id"] == "mine-1"
    assert body["items"][0]["distance_m"] == 1500.0


def test_list_activities_orders_by_started_at_desc():
    h, my_id = _auth_headers()
    _seed_activity(my_id, f"{my_id}:older", distance_m=1000)
    with SessionLocal() as db:
        old = db.query(Activity).filter(Activity.id == f"{my_id}:older").first()
        old.started_at = datetime(2026, 5, 20, 8, tzinfo=timezone.utc)
        db.commit()
    _seed_activity(my_id, f"{my_id}:newer", distance_m=2000)
    items = client.get("/activities", headers=h).json()["items"]
    assert [i["id"] for i in items] == ["newer", "older"]


def test_get_activity_returns_points():
    h, my_id = _auth_headers()
    _seed_activity(my_id, f"{my_id}:withpoints", with_points=True)
    body = client.get("/activities/withpoints", headers=h).json()
    assert body["id"] == "withpoints"
    assert len(body["points"]) == 3
    assert body["points"][0]["lat"] == 52.5


def test_get_activity_404_for_other_users_id():
    h, _ = _auth_headers("a@example.com", "alpha")
    _, other_id = _auth_headers("b@example.com", "beta")
    _seed_activity(other_id, f"{other_id}:secret")
    response = client.get("/activities/secret", headers=h)
    assert response.status_code == 404
