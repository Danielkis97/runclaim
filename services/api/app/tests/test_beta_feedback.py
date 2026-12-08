from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import User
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


def _register(email: str = "alice@example.com", username: str = "alice") -> tuple[str, dict]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _make_admin(user_id: str) -> None:
    with SessionLocal() as db:
        user = db.get(User, user_id)
        user.is_admin = True
        db.commit()


def test_submit_beta_feedback_persists():
    _, h = _register()
    response = client.post(
        "/moderation/beta-feedback",
        json={"note": "Recording crashes when I tap Save.", "app_version": "0.4.0", "platform": "ios"},
        headers=h,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "open"
    assert "id" in body


def test_submit_beta_feedback_requires_auth():
    response = client.post("/moderation/beta-feedback", json={"note": "x"})
    assert response.status_code == 401


def test_list_beta_feedback_requires_admin():
    _, h = _register()
    response = client.get("/moderation/admin/beta-feedback", headers=h)
    assert response.status_code == 403


def test_list_beta_feedback_admin_sees_entries():
    user_id, h = _register()
    client.post("/moderation/beta-feedback", json={"note": "Bug A"}, headers=h)
    client.post("/moderation/beta-feedback", json={"note": "Bug B"}, headers=h)
    _make_admin(user_id)
    response = client.get("/moderation/admin/beta-feedback", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert len(body["items"]) == 2
    assert {item["note"] for item in body["items"]} == {"Bug A", "Bug B"}


def test_list_beta_feedback_status_filter():
    user_id, h = _register()
    client.post("/moderation/beta-feedback", json={"note": "Bug A"}, headers=h)
    _make_admin(user_id)
    response = client.get("/moderation/admin/beta-feedback?status=fixed", headers=h)
    assert response.json()["items"] == []
    response = client.get("/moderation/admin/beta-feedback?status=open", headers=h)
    assert len(response.json()["items"]) == 1
