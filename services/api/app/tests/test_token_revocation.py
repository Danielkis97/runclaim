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


def _register(email: str = "alice@example.com", username: str = "alice") -> str:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["access_token"]


def test_new_user_has_token_version_zero():
    _register()
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "alice@example.com").first()
        assert user is not None
        assert user.token_version == 0


def test_token_works_normally():
    token = _register()
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "alice@example.com"


def test_token_version_bump_revokes_existing_token():
    token = _register()
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/auth/me", headers=headers).status_code == 200

    # Simulate a server-side revocation (what logout/reset/change will do).
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "alice@example.com").first()
        user.token_version += 1
        db.commit()

    revoked = client.get("/auth/me", headers=headers)
    assert revoked.status_code == 401
    assert revoked.json()["detail"] == "token_revoked"


def test_logout_revokes_current_token():
    token = _register()
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/auth/me", headers=headers).status_code == 200

    out = client.post("/auth/logout", headers=headers)
    assert out.status_code == 200
    assert out.json() == {"ok": True}

    # Same token must now be rejected.
    assert client.get("/auth/me", headers=headers).status_code == 401


def test_logout_requires_auth():
    assert client.post("/auth/logout").status_code == 401


def test_change_password_revokes_old_token_and_returns_new_one():
    old_token = _register()
    old_headers = {"Authorization": f"Bearer {old_token}"}

    resp = client.post(
        "/auth/change-password",
        json={"old_password": "password123", "new_password": "newpassword456"},
        headers=old_headers,
    )
    assert resp.status_code == 200
    new_token = resp.json()["access_token"]
    assert new_token and new_token != old_token

    # Old token is dead; the freshly issued token works.
    assert client.get("/auth/me", headers=old_headers).status_code == 401
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200


def test_reset_password_revokes_existing_sessions():
    from app.db.models import PasswordResetToken, now_utc
    from datetime import timedelta

    old_token = _register()
    old_headers = {"Authorization": f"Bearer {old_token}"}
    assert client.get("/auth/me", headers=old_headers).status_code == 200

    # Insert a reset token directly (forgot-password issues these; we don't
    # exercise email here).
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "alice@example.com").first()
        db.add(PasswordResetToken(
            token="reset-tok-1-valid12",
            user_id=user.id,
            expires_at=now_utc() + timedelta(hours=1),
            created_at=now_utc(),
        ))
        db.commit()

    resp = client.post("/auth/reset-password", json={"token": "reset-tok-1-valid12", "new_password": "brandnewpw789"})
    assert resp.status_code == 200

    # The pre-reset session is revoked.
    assert client.get("/auth/me", headers=old_headers).status_code == 401
    # The new password logs in and the issued token works.
    login = client.post("/auth/login", json={"email": "alice@example.com", "password": "brandnewpw789"})
    assert login.status_code == 200
    fresh = login.json()["access_token"]
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {fresh}"}).status_code == 200
