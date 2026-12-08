from __future__ import annotations

import os
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, Kudo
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


def _auth(email: str, username: str) -> tuple[dict, str]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}, body["user"]["id"]


def _seed_activity(user_id: str, activity_id: str) -> None:
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        db.add(Activity(
            id=activity_id, user_id=user_id, type="jog",
            started_at=now, ended_at=now,
            duration_seconds=600, moving_duration_seconds=600,
            distance_m=2000, avg_speed_kmh=12, max_speed_kmh=15,
            avg_pace_sec_km=300, pause_ratio=0, gps_quality_score=0.9,
            anti_cheat_score=90, claim_integrity=0.5,
            is_valid_for_capture=True, analysis_status="valid_capture",
        ))
        db.commit()


def _befriend(h_a: dict, h_b: dict) -> None:
    body = client.post("/friends/request", json={"username": "bob"}, headers=h_a).json()
    client.post(f"/friends/{body['id']}/accept", headers=h_b)


def test_friend_can_give_kudos_on_my_activity():
    h_a, alice_id = _auth("alice@example.com", "alice")
    h_b, bob_id = _auth("bob@example.com", "bob")
    _befriend(h_a, h_b)
    _seed_activity(alice_id, f"{alice_id}:run-1")
    response = client.post(f"/activities/run-1/kudos", headers=h_b)
    assert response.status_code == 201
    assert response.json()["already_given"] is False
    with SessionLocal() as db:
        assert db.query(Kudo).count() == 1


def test_cannot_kudos_own_activity():
    h, user_id = _auth("solo@example.com", "solo")
    _seed_activity(user_id, f"{user_id}:run")
    response = client.post(f"/activities/run/kudos", headers=h)
    assert response.status_code == 400


def test_cannot_kudos_stranger_activity():
    h_a, alice_id = _auth("a@example.com", "alice")
    h_b, _ = _auth("b@example.com", "bob")
    # No friendship between alice and bob
    _seed_activity(alice_id, f"{alice_id}:hidden")
    response = client.post(f"/activities/hidden/kudos", headers=h_b)
    assert response.status_code == 404


def test_second_kudos_is_idempotent():
    h_a, alice_id = _auth("alice@example.com", "alice")
    h_b, _ = _auth("bob@example.com", "bob")
    _befriend(h_a, h_b)
    _seed_activity(alice_id, f"{alice_id}:r")
    client.post(f"/activities/r/kudos", headers=h_b)
    second = client.post(f"/activities/r/kudos", headers=h_b)
    assert second.status_code == 201
    assert second.json()["already_given"] is True
    with SessionLocal() as db:
        assert db.query(Kudo).count() == 1


def test_kudo_pair_is_unique_under_concurrent_insert():
    """[wave3-#13] Two concurrent kudos on the same activity by the same user
    can't both insert (uq_kudo_activity_user). The route now catches the
    IntegrityError and returns the existing row instead of a 500; this proves the
    DB-level guard the handler relies on."""
    from sqlalchemy.exc import IntegrityError

    h_a, alice_id = _auth("alice@example.com", "alice")
    h_b, bob_id = _auth("bob@example.com", "bob")
    _seed_activity(alice_id, f"{alice_id}:r")
    with SessionLocal() as db1, SessionLocal() as db2:
        db1.add(Kudo(activity_id=f"{alice_id}:r", user_id=bob_id, reaction="clap", created_at=datetime.now(timezone.utc)))
        db1.commit()
        db2.add(Kudo(activity_id=f"{alice_id}:r", user_id=bob_id, reaction="fire", created_at=datetime.now(timezone.utc)))
        with pytest.raises(IntegrityError):
            db2.commit()


def test_remove_kudos_deletes_row():
    h_a, alice_id = _auth("alice@example.com", "alice")
    h_b, _ = _auth("bob@example.com", "bob")
    _befriend(h_a, h_b)
    _seed_activity(alice_id, f"{alice_id}:r")
    client.post(f"/activities/r/kudos", headers=h_b)
    response = client.delete(f"/activities/r/kudos", headers=h_b)
    assert response.status_code == 204
    with SessionLocal() as db:
        assert db.query(Kudo).count() == 0


def test_friends_feed_lists_friend_activities():
    h_a, alice_id = _auth("alice@example.com", "alice")
    h_b, _ = _auth("bob@example.com", "bob")
    _befriend(h_a, h_b)
    _seed_activity(alice_id, f"{alice_id}:r1")
    body = client.get("/activities/feed/friends", headers=h_b).json()
    assert len(body["items"]) == 1
    item = body["items"][0]
    assert item["id"] == "r1"
    assert item["owner_username"] == "alice"
    assert item["kudo_count"] == 0
    assert item["i_gave_kudos"] is False


def test_friends_feed_marks_my_kudos():
    h_a, alice_id = _auth("alice@example.com", "alice")
    h_b, _ = _auth("bob@example.com", "bob")
    _befriend(h_a, h_b)
    _seed_activity(alice_id, f"{alice_id}:r2")
    client.post(f"/activities/r2/kudos", headers=h_b)
    body = client.get("/activities/feed/friends", headers=h_b).json()
    item = body["items"][0]
    assert item["kudo_count"] == 1
    assert item["i_gave_kudos"] is True


def test_feed_empty_for_friendless_user():
    h, _ = _auth("lonely@example.com", "lonely")
    body = client.get("/activities/feed/friends", headers=h).json()
    assert body["items"] == []
