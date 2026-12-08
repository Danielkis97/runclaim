from __future__ import annotations

import os
import time
from unittest import mock

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import User
from app.db.session import SessionLocal, engine
from app.main import app
from app.services import oauth as oauth_service

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    os.environ["OAUTH_VERIFY_MODE"] = "stub"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def test_oauth_login_creates_user_for_new_subject():
    response = client.post(
        "/auth/oauth/apple",
        json={"id_token": "stub:apple1@example.com:apple-sub-A"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["user"]["email"] == "apple1@example.com"
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "apple1@example.com").first()
        assert user is not None
        assert user.oauth_provider == "apple"
        assert user.oauth_subject == "apple-sub-A"
        assert user.password_hash is None


def test_oauth_login_returns_token_usable_on_me():
    body = client.post(
        "/auth/oauth/google",
        json={"id_token": "stub:google1@example.com:google-sub-1"},
    ).json()
    h = {"Authorization": f"Bearer {body['access_token']}"}
    me = client.get("/auth/me", headers=h).json()
    assert me["email"] == "google1@example.com"


def test_oauth_login_reuses_existing_oauth_user():
    first = client.post(
        "/auth/oauth/apple",
        json={"id_token": "stub:repeat@example.com:apple-sub-R"},
    ).json()["user"]
    second = client.post(
        "/auth/oauth/apple",
        json={"id_token": "stub:repeat@example.com:apple-sub-R"},
    ).json()["user"]
    assert first["id"] == second["id"]
    with SessionLocal() as db:
        assert db.query(User).count() == 1


def test_oauth_login_links_existing_email_account():
    client.post(
        "/auth/register",
        json={"email": "link@example.com", "username": "linker", "password": "password123", "age_confirmed": True},
    )
    response = client.post(
        "/auth/oauth/google",
        json={"id_token": "stub:link@example.com:google-sub-L"},
    )
    assert response.status_code == 200
    with SessionLocal() as db:
        users = db.query(User).all()
        assert len(users) == 1
        assert users[0].oauth_provider == "google"
        assert users[0].oauth_subject == "google-sub-L"


def test_oauth_login_rejects_unknown_provider():
    response = client.post(
        "/auth/oauth/twitter",
        json={"id_token": "stub:tw@example.com:tw-sub"},
    )
    assert response.status_code == 400


def test_oauth_login_rejects_malformed_stub_token():
    response = client.post(
        "/auth/oauth/apple",
        json={"id_token": "stub:not-an-email:apple-sub"},
    )
    assert response.status_code == 401


def test_prod_mode_apple_without_bundle_id_returns_501():
    os.environ["OAUTH_VERIFY_MODE"] = "prod"
    os.environ.pop("APPLE_BUNDLE_IDS", None)
    try:
        response = client.post("/auth/oauth/apple", json={"id_token": "doesn't matter"})
        assert response.status_code == 501
        assert response.json()["detail"] == "apple_oauth_production_not_configured"
    finally:
        os.environ["OAUTH_VERIFY_MODE"] = "stub"


def test_prod_mode_google_without_client_id_returns_501():
    os.environ["OAUTH_VERIFY_MODE"] = "prod"
    os.environ.pop("GOOGLE_CLIENT_IDS", None)
    try:
        response = client.post("/auth/oauth/google", json={"id_token": "doesn't matter"})
        assert response.status_code == 501
    finally:
        os.environ["OAUTH_VERIFY_MODE"] = "stub"


def test_prod_mode_google_accepts_valid_tokeninfo_response():
    os.environ["OAUTH_VERIFY_MODE"] = "prod"
    os.environ["GOOGLE_CLIENT_IDS"] = "1234.apps.googleusercontent.com"
    fake_response = mock.MagicMock(
        status_code=200,
        json=lambda: {
            "aud": "1234.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "sub": "google-sub-prod-1",
            "email": "user@gmail.com",
            "email_verified": True,
            "exp": str(int(time.time()) + 3600),
        },
    )
    try:
        with mock.patch.object(oauth_service.httpx, "get", return_value=fake_response):
            response = client.post("/auth/oauth/google", json={"id_token": "real.id.token"})
        assert response.status_code == 200
        body = response.json()
        assert body["user"]["email"] == "user@gmail.com"
    finally:
        os.environ["OAUTH_VERIFY_MODE"] = "stub"
        os.environ.pop("GOOGLE_CLIENT_IDS", None)


def test_prod_mode_google_rejects_wrong_audience():
    os.environ["OAUTH_VERIFY_MODE"] = "prod"
    os.environ["GOOGLE_CLIENT_IDS"] = "expected.client.id"
    fake_response = mock.MagicMock(
        status_code=200,
        json=lambda: {
            "aud": "wrong.client.id",
            "iss": "https://accounts.google.com",
            "sub": "x",
            "email": "x@example.com",
            "email_verified": True,
            "exp": str(int(time.time()) + 3600),
        },
    )
    try:
        with mock.patch.object(oauth_service.httpx, "get", return_value=fake_response):
            response = client.post("/auth/oauth/google", json={"id_token": "any.fake.token.xyz"})
        assert response.status_code == 401
        assert response.json()["detail"] == "google_token_audience_mismatch"
    finally:
        os.environ["OAUTH_VERIFY_MODE"] = "stub"
        os.environ.pop("GOOGLE_CLIENT_IDS", None)


def test_prod_mode_google_rejects_unverified_email():
    os.environ["OAUTH_VERIFY_MODE"] = "prod"
    os.environ["GOOGLE_CLIENT_IDS"] = "client.id"
    fake_response = mock.MagicMock(
        status_code=200,
        json=lambda: {
            "aud": "client.id",
            "iss": "https://accounts.google.com",
            "sub": "x",
            "email": "x@example.com",
            "email_verified": False,
            "exp": str(int(time.time()) + 3600),
        },
    )
    try:
        with mock.patch.object(oauth_service.httpx, "get", return_value=fake_response):
            response = client.post("/auth/oauth/google", json={"id_token": "any.fake.token.xyz"})
        assert response.status_code == 401
        assert response.json()["detail"] == "google_email_not_verified"
    finally:
        os.environ["OAUTH_VERIFY_MODE"] = "stub"
        os.environ.pop("GOOGLE_CLIENT_IDS", None)


def _apple_decoded(email_verified):
    return {"email": "applefan@example.com", "sub": "apple-sub-prod", "email_verified": email_verified}


def test_prod_mode_apple_rejects_unverified_email():
    os.environ["OAUTH_VERIFY_MODE"] = "prod"
    os.environ["APPLE_BUNDLE_IDS"] = "com.runclaim.app"
    try:
        with mock.patch.object(oauth_service, "_apple_signing_key", return_value=mock.MagicMock(key="k")), \
             mock.patch.object(oauth_service.jwt, "decode", return_value=_apple_decoded(False)):
            response = client.post("/auth/oauth/apple", json={"id_token": "fake.apple.token"})
        assert response.status_code == 401
        assert response.json()["detail"] == "apple_email_not_verified"
    finally:
        os.environ["OAUTH_VERIFY_MODE"] = "stub"
        os.environ.pop("APPLE_BUNDLE_IDS", None)


def test_prod_mode_apple_accepts_verified_email():
    os.environ["OAUTH_VERIFY_MODE"] = "prod"
    os.environ["APPLE_BUNDLE_IDS"] = "com.runclaim.app"
    try:
        with mock.patch.object(oauth_service, "_apple_signing_key", return_value=mock.MagicMock(key="k")), \
             mock.patch.object(oauth_service.jwt, "decode", return_value=_apple_decoded(True)):
            response = client.post("/auth/oauth/apple", json={"id_token": "fake.apple.token"})
        assert response.status_code == 200
        assert response.json()["user"]["email"] == "applefan@example.com"
    finally:
        os.environ["OAUTH_VERIFY_MODE"] = "stub"
        os.environ.pop("APPLE_BUNDLE_IDS", None)


def test_email_login_still_works_for_oauth_user_without_password():
    # OAuth-only users have password_hash=None. verify_password returns False
    # for that case, so /auth/login must respond 401 instead of crashing.
    client.post(
        "/auth/oauth/apple",
        json={"id_token": "stub:oauthonly@example.com:apple-sub-O"},
    )
    response = client.post(
        "/auth/login",
        json={"email": "oauthonly@example.com", "password": "anything"},
    )
    assert response.status_code == 401
