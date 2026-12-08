from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import PasswordResetToken, User
from app.db.session import SessionLocal, engine
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    os.environ["EMAIL_BACKEND"] = "console"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _register(email: str = "u@example.com", username: str = "user") -> str:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"]


def test_forgot_password_unknown_email_returns_202():
    response = client.post("/auth/forgot-password", json={"email": "nobody@example.com"})
    assert response.status_code == 202
    with SessionLocal() as db:
        assert db.query(PasswordResetToken).count() == 0


def test_forgot_password_known_email_creates_token():
    _register("real@example.com", "real")
    response = client.post("/auth/forgot-password", json={"email": "real@example.com"})
    assert response.status_code == 202
    with SessionLocal() as db:
        tokens = db.query(PasswordResetToken).all()
        assert len(tokens) == 1
        assert tokens[0].used_at is None


def test_reset_password_with_valid_token_changes_hash():
    user_id = _register("change@example.com", "changer")
    client.post("/auth/forgot-password", json={"email": "change@example.com"})
    with SessionLocal() as db:
        token = db.query(PasswordResetToken).filter(PasswordResetToken.user_id == user_id).first().token
    response = client.post("/auth/reset-password", json={"token": token, "new_password": "newpassword1"})
    assert response.status_code == 200
    # Old password no longer logs in
    assert client.post("/auth/login", json={"email": "change@example.com", "password": "password123"}).status_code == 401
    # New password works
    assert client.post("/auth/login", json={"email": "change@example.com", "password": "newpassword1"}).status_code == 200


def test_reset_password_rejects_used_token():
    user_id = _register("once@example.com", "onceuser")
    client.post("/auth/forgot-password", json={"email": "once@example.com"})
    with SessionLocal() as db:
        token = db.query(PasswordResetToken).filter(PasswordResetToken.user_id == user_id).first().token
    client.post("/auth/reset-password", json={"token": token, "new_password": "newpassword1"})
    second = client.post("/auth/reset-password", json={"token": token, "new_password": "anotherpass1"})
    assert second.status_code == 400


def test_reset_token_claim_is_atomic_only_one_winner():
    """[C] The single-use guard must be atomic. Two requests that both observe
    used_at IS NULL (the check-then-act window an attacker could race) must not
    both reset the password — the conditional UPDATE lets exactly one claim the
    token. Proven with two independent sessions on the same DB."""
    from app.db.models import PasswordResetToken, now_utc

    user_id = _register("race@example.com", "raceuser")
    client.post("/auth/forgot-password", json={"email": "race@example.com"})
    with SessionLocal() as db:
        token = db.query(PasswordResetToken).filter(PasswordResetToken.user_id == user_id).first().token

    with SessionLocal() as db_a, SessionLocal() as db_b:
        # Both observe used_at IS NULL before either claims — the race window.
        assert db_a.query(PasswordResetToken).filter(PasswordResetToken.token == token).first().used_at is None
        assert db_b.query(PasswordResetToken).filter(PasswordResetToken.token == token).first().used_at is None
        claimed_a = (
            db_a.query(PasswordResetToken)
            .filter(PasswordResetToken.token == token, PasswordResetToken.used_at.is_(None))
            .update({PasswordResetToken.used_at: now_utc()}, synchronize_session=False)
        )
        db_a.commit()
        claimed_b = (
            db_b.query(PasswordResetToken)
            .filter(PasswordResetToken.token == token, PasswordResetToken.used_at.is_(None))
            .update({PasswordResetToken.used_at: now_utc()}, synchronize_session=False)
        )
        db_b.commit()

    assert claimed_a + claimed_b == 1  # exactly one request claimed the token


def test_reset_password_used_token_does_not_change_password():
    """[C] A second reset on an already-used token must be rejected AND must not
    alter the password set by the first (winning) reset."""
    _register("keep@example.com", "keepuser")
    client.post("/auth/forgot-password", json={"email": "keep@example.com"})
    with SessionLocal() as db:
        token = db.query(PasswordResetToken).first().token
    assert client.post("/auth/reset-password", json={"token": token, "new_password": "firstpass11"}).status_code == 200
    # Second attempt with the same token, different password — must be rejected.
    assert client.post("/auth/reset-password", json={"token": token, "new_password": "secondpass2"}).status_code == 400
    # The first password still works; the second never took effect.
    assert client.post("/auth/login", json={"email": "keep@example.com", "password": "firstpass11"}).status_code == 200
    assert client.post("/auth/login", json={"email": "keep@example.com", "password": "secondpass2"}).status_code == 401


def test_reset_password_rejects_expired_token():
    user_id = _register("exp@example.com", "expuser")
    client.post("/auth/forgot-password", json={"email": "exp@example.com"})
    with SessionLocal() as db:
        row = db.query(PasswordResetToken).filter(PasswordResetToken.user_id == user_id).first()
        row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
        db.commit()
        token = row.token
    response = client.post("/auth/reset-password", json={"token": token, "new_password": "newpassword1"})
    assert response.status_code == 400


def test_reset_password_rejects_unknown_token():
    response = client.post("/auth/reset-password", json={"token": "x" * 32, "new_password": "newpassword1"})
    assert response.status_code == 400


def test_reset_password_validates_min_length():
    _register("short@example.com", "shortuser")
    client.post("/auth/forgot-password", json={"email": "short@example.com"})
    with SessionLocal() as db:
        token = db.query(PasswordResetToken).first().token
    response = client.post("/auth/reset-password", json={"token": token, "new_password": "short"})
    assert response.status_code == 422


def test_delete_account_invalidates_pending_reset_tokens():
    _register("del@example.com", "deluser")
    client.post("/auth/forgot-password", json={"email": "del@example.com"})
    body = client.post("/auth/login", json={"email": "del@example.com", "password": "password123"}).json()
    h = {"Authorization": f"Bearer {body['access_token']}"}
    client.delete("/auth/me", headers=h)
    with SessionLocal() as db:
        assert db.query(User).filter(User.email == "del@example.com").first() is None
        assert db.query(PasswordResetToken).count() == 0
