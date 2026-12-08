from __future__ import annotations

import os
from unittest import mock

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import PushToken, User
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


def _register(email: str = "a@example.com", username: str = "alice") -> tuple[str, dict]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _register_device(user_id: str) -> None:
    with SessionLocal() as db:
        db.add(PushToken(user_id=user_id, expo_token="ExpoPushToken[xxx]", platform="ios"))
        db.commit()


def test_send_to_user_default_sends():
    user_id, _ = _register()
    _register_device(user_id)
    with SessionLocal() as db, mock.patch("app.services.push._dispatch") as dispatch_mock:
        count = send_to_user(db, user_id, "hi", "test", category="kudos")
    assert count == 1
    assert dispatch_mock.call_count == 1


def test_send_to_user_muted_kudos_blocked():
    user_id, h = _register()
    _register_device(user_id)
    client.patch("/auth/me", json={"muted_push_categories": "kudos"}, headers=h)
    with SessionLocal() as db, mock.patch("app.services.push._dispatch") as dispatch_mock:
        count = send_to_user(db, user_id, "hi", "test", category="kudos")
    assert count == 0
    assert dispatch_mock.call_count == 0


def test_send_to_user_muted_other_still_passes_through():
    user_id, h = _register()
    _register_device(user_id)
    client.patch("/auth/me", json={"muted_push_categories": "kudos"}, headers=h)
    with SessionLocal() as db, mock.patch("app.services.push._dispatch") as dispatch_mock:
        count = send_to_user(db, user_id, "hi", "test", category="achievement")
    assert count == 1
    assert dispatch_mock.call_count == 1


def test_clearing_mute_re_enables_pushes():
    user_id, h = _register()
    _register_device(user_id)
    client.patch("/auth/me", json={"muted_push_categories": "achievement,kudos"}, headers=h)
    with SessionLocal() as db, mock.patch("app.services.push._dispatch"):
        assert send_to_user(db, user_id, "hi", "test", category="achievement") == 0
    # Clear by sending an empty string — the schema interprets it as "none".
    client.patch("/auth/me", json={"muted_push_categories": ""}, headers=h)
    with SessionLocal() as db, mock.patch("app.services.push._dispatch"):
        assert send_to_user(db, user_id, "hi", "test", category="achievement") == 1


def test_me_endpoint_surfaces_muted_categories():
    _, h = _register()
    client.patch("/auth/me", json={"muted_push_categories": "kudos,achievement"}, headers=h)
    body = client.get("/auth/me", headers=h).json()
    assert body["muted_push_categories"] == "kudos,achievement"
