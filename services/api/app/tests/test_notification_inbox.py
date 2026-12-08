from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import NotificationLog
from app.db.session import SessionLocal, engine
from app.main import app
from app.services.push import send_to_user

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


def test_send_to_user_persists_to_inbox():
    user_id, h = _register()
    with SessionLocal() as db:
        send_to_user(db, user_id, "Test", "Body", category="kudos")
    body = client.get("/notifications/inbox", headers=h).json()
    assert body["unread"] == 1
    assert len(body["items"]) == 1
    item = body["items"][0]
    assert item["title"] == "Test"
    assert item["category"] == "kudos"
    assert item["read"] is False


def test_muted_category_does_not_persist():
    user_id, h = _register()
    client.patch("/auth/me", json={"muted_push_categories": "kudos"}, headers=h)
    with SessionLocal() as db:
        send_to_user(db, user_id, "Test", "Body", category="kudos")
    body = client.get("/notifications/inbox", headers=h).json()
    assert body["items"] == []
    assert body["unread"] == 0


def test_mark_one_read():
    user_id, h = _register()
    with SessionLocal() as db:
        send_to_user(db, user_id, "Test", "Body", category="achievement")
    body = client.get("/notifications/inbox", headers=h).json()
    notif_id = body["items"][0]["id"]
    response = client.post(f"/notifications/inbox/{notif_id}/read", headers=h)
    assert response.status_code == 204
    body2 = client.get("/notifications/inbox", headers=h).json()
    assert body2["unread"] == 0
    assert body2["items"][0]["read"] is True


def test_mark_all_read_clears_unread():
    user_id, h = _register()
    with SessionLocal() as db:
        send_to_user(db, user_id, "A", "B", category="achievement")
        send_to_user(db, user_id, "C", "D", category="kudos")
    body = client.get("/notifications/inbox", headers=h).json()
    assert body["unread"] == 2
    client.post("/notifications/inbox/read-all", headers=h)
    body2 = client.get("/notifications/inbox", headers=h).json()
    assert body2["unread"] == 0


def test_inbox_isolated_per_user():
    user_a_id, h_a = _register()
    user_b_id, h_b = _register("b@example.com", "bob")
    with SessionLocal() as db:
        send_to_user(db, user_a_id, "Alice", "msg", category="kudos")
        send_to_user(db, user_b_id, "Bob", "msg", category="kudos")
    body_a = client.get("/notifications/inbox", headers=h_a).json()
    body_b = client.get("/notifications/inbox", headers=h_b).json()
    assert len(body_a["items"]) == 1
    assert len(body_b["items"]) == 1
    assert body_a["items"][0]["title"] == "Alice"
    assert body_b["items"][0]["title"] == "Bob"


def test_inbox_orders_latest_first():
    """Different categories don't merge — verify latest-first ordering by
    sending one of each category."""
    user_id, h = _register()
    with SessionLocal() as db:
        send_to_user(db, user_id, "first", "x", category="kudos")
        send_to_user(db, user_id, "second", "x", category="achievement")
    body = client.get("/notifications/inbox", headers=h).json()
    titles = [item["title"] for item in body["items"]]
    assert titles == ["second", "first"]
