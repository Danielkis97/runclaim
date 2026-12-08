from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.session import engine


@pytest.fixture
def app_with_rate_limit():
    """The default conftest disables rate-limiting so the bulk of the suite
    can hammer endpoints freely. This fixture re-enables it and reloads the
    app so we can exercise the actual 429 path."""
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    os.environ.pop("RATE_LIMIT_DISABLED", None)

    # Re-import the limiter + app with the env flipped. importlib.reload on
    # the limiter module gives us a fresh enabled instance; we then reimport
    # routes/auth so the module-level decorator picks it up.
    import importlib
    from app.services import rate_limit
    importlib.reload(rate_limit)
    from app.routes import auth as auth_module
    importlib.reload(auth_module)
    from app import main as main_module
    importlib.reload(main_module)

    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    try:
        yield TestClient(main_module.app)
    finally:
        Base.metadata.drop_all(bind=engine)
        # Restore the test-time default so subsequent tests in other files
        # are not affected.
        os.environ["RATE_LIMIT_DISABLED"] = "1"
        importlib.reload(rate_limit)
        importlib.reload(auth_module)
        importlib.reload(main_module)


def test_login_rate_limit_kicks_in(app_with_rate_limit):
    client = app_with_rate_limit
    # Limit is 20/5minute; fire 25 logins for a non-existent account.
    seen_429 = False
    for _ in range(25):
        response = client.post(
            "/auth/login",
            json={"email": "ghost@example.com", "password": "wrong"},
        )
        if response.status_code == 429:
            seen_429 = True
            break
    assert seen_429, "expected at least one 429 within 25 burst requests"


def test_register_endpoint_still_works_under_limit(app_with_rate_limit):
    client = app_with_rate_limit
    response = client.post(
        "/auth/register",
        json={"email": "alice@example.com", "username": "alice", "password": "password123", "age_confirmed": True},
    )
    assert response.status_code == 200


@pytest.fixture
def app_with_rate_limit_contacts():
    """Like app_with_rate_limit but ALSO reloads the friends + spectate route
    modules so their @limiter.limit decorators bind to the freshly-enabled
    limiter instance."""
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    os.environ.pop("RATE_LIMIT_DISABLED", None)
    import importlib
    from app.services import rate_limit
    importlib.reload(rate_limit)
    from app.routes import friends as friends_module
    importlib.reload(friends_module)
    from app.routes import spectate as spectate_module
    importlib.reload(spectate_module)
    from app import main as main_module
    importlib.reload(main_module)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    try:
        yield TestClient(main_module.app)
    finally:
        Base.metadata.drop_all(bind=engine)
        os.environ["RATE_LIMIT_DISABLED"] = "1"
        importlib.reload(rate_limit)
        importlib.reload(friends_module)
        importlib.reload(spectate_module)
        importlib.reload(main_module)


def test_friend_request_rate_limit_is_per_user(app_with_rate_limit_contacts):
    client = app_with_rate_limit_contacts

    def reg(email: str, username: str) -> dict:
        body = client.post(
            "/auth/register",
            json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
        ).json()
        return {"Authorization": f"Bearer {body['access_token']}"}

    flooder1 = reg("f1@example.com", "flooder1")
    flooder2 = reg("f2@example.com", "flooder2")
    reg("victim@example.com", "victim")

    seen_429 = False
    for _ in range(25):
        if client.post("/friends/request", headers=flooder1, json={"username": "victim"}).status_code == 429:
            seen_429 = True
            break
    assert seen_429, "flooder1 should hit the per-user friend-request limit"

    # flooder2: different user, SAME TestClient IP. Per-user keying gives it a
    # fresh budget; IP-keying would (wrongly) already be exhausted.
    assert client.post("/friends/request", headers=flooder2, json={"username": "victim"}).status_code != 429


def test_reset_password_rate_limited(app_with_rate_limit):
    client = app_with_rate_limit
    seen_429 = False
    for _ in range(15):
        r = client.post("/auth/reset-password", json={"token": "bogus-bogus-bogus", "new_password": "whateverpass1"})
        if r.status_code == 429:
            seen_429 = True
            break
    assert seen_429, "expected reset-password to 429 within 15 bursts"


def test_change_password_rate_limited_per_user(app_with_rate_limit):
    client = app_with_rate_limit
    reg = client.post(
        "/auth/register",
        json={"email": "rl@example.com", "username": "rluser", "password": "password123", "age_confirmed": True},
    ).json()
    headers = {"Authorization": f"Bearer {reg['access_token']}"}
    seen_429 = False
    for _ in range(15):
        # Wrong old password → 400, but each attempt still consumes budget.
        r = client.post(
            "/auth/change-password",
            json={"old_password": "wrong", "new_password": "whateverpass1"},
            headers=headers,
        )
        if r.status_code == 429:
            seen_429 = True
            break
    assert seen_429, "expected change-password to 429 within 15 bursts"
