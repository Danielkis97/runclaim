from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import UserBlock, UserReport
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


def _auth(email: str, username: str) -> tuple[str, dict]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


# Block ---------------------------------------------------------------------


def test_block_creates_row():
    user_a_id, h_a = _auth("a@example.com", "alice")
    user_b_id, _ = _auth("b@example.com", "bob")
    response = client.post("/moderation/block", json={"user_id": user_b_id}, headers=h_a)
    assert response.status_code == 201
    with SessionLocal() as db:
        rows = db.query(UserBlock).all()
        assert len(rows) == 1
        assert rows[0].blocker_id == user_a_id
        assert rows[0].blocked_id == user_b_id


def test_block_self_rejected():
    user_a_id, h_a = _auth("a@example.com", "alice")
    response = client.post("/moderation/block", json={"user_id": user_a_id}, headers=h_a)
    assert response.status_code == 400


def test_block_unknown_user_404():
    _, h = _auth("a@example.com", "alice")
    response = client.post("/moderation/block", json={"user_id": "nope"}, headers=h)
    assert response.status_code == 404


def test_block_idempotent():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, _ = _auth("b@example.com", "bob")
    first = client.post("/moderation/block", json={"user_id": user_b_id}, headers=h_a).json()
    second = client.post("/moderation/block", json={"user_id": user_b_id}, headers=h_a).json()
    assert second["id"] == first["id"]
    assert second["already_blocked"] is True


def test_unblock_removes_row():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, _ = _auth("b@example.com", "bob")
    client.post("/moderation/block", json={"user_id": user_b_id}, headers=h_a)
    response = client.delete(f"/moderation/block/{user_b_id}", headers=h_a)
    assert response.status_code == 204
    with SessionLocal() as db:
        assert db.query(UserBlock).count() == 0


def test_list_blocks_returns_username():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, _ = _auth("b@example.com", "bob")
    client.post("/moderation/block", json={"user_id": user_b_id}, headers=h_a)
    body = client.get("/moderation/blocks", headers=h_a).json()
    assert len(body["items"]) == 1
    assert body["items"][0]["username"] == "bob"


# Block-aware feature gates -------------------------------------------------


def test_blocked_user_cannot_send_spectator_request():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    client.post("/moderation/block", json={"user_id": user_b_id}, headers=h_a)
    # Bob tries to spectate alice — blocker invisible to bob.
    response = client.post("/spectate/request", json={"runner_username": "alice"}, headers=h_b)
    assert response.status_code == 404


# Report --------------------------------------------------------------------


def test_report_creates_row():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, _ = _auth("b@example.com", "bob")
    response = client.post(
        "/moderation/report",
        json={"user_id": user_b_id, "reason": "spam", "note": "Floods my feed."},
        headers=h_a,
    )
    assert response.status_code == 201
    with SessionLocal() as db:
        rows = db.query(UserReport).all()
        assert len(rows) == 1
        assert rows[0].reason == "spam"
        assert rows[0].status == "open"


def test_report_invalid_reason_rejected():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, _ = _auth("b@example.com", "bob")
    response = client.post(
        "/moderation/report",
        json={"user_id": user_b_id, "reason": "wrong-color-shoes"},
        headers=h_a,
    )
    assert response.status_code == 400


def test_report_self_rejected():
    user_a_id, h_a = _auth("a@example.com", "alice")
    response = client.post(
        "/moderation/report",
        json={"user_id": user_a_id, "reason": "spam"},
        headers=h_a,
    )
    assert response.status_code == 400
