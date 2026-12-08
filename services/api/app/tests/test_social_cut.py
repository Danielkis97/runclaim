from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.session import engine
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _auth(email: str, username: str) -> dict:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


def test_comment_endpoints_are_gone():
    h = _auth("c@example.com", "cuser")
    assert client.post("/activities/some-act/comments", json={"body": "hi"}, headers=h).status_code in (404, 405)
    assert client.get("/activities/some-act/comments", headers=h).status_code in (404, 405)
    assert client.delete("/activities/some-act/comments/1", headers=h).status_code in (404, 405)


def test_photo_endpoint_is_gone():
    h = _auth("p@example.com", "puser")
    assert client.patch("/activities/some-act/photo", json={"photo_url": "x"}, headers=h).status_code in (404, 405)


def test_friend_suggestions_endpoint_is_gone():
    h = _auth("s@example.com", "suser")
    assert client.get("/friends/suggestions", headers=h).status_code in (404, 405)
