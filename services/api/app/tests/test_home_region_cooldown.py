from __future__ import annotations

import os
from datetime import timedelta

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


def _register(email="alice@example.com", username="alice") -> dict:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


def test_new_user_region_changed_at_is_none():
    _register()
    with SessionLocal() as db:
        u = db.query(User).filter(User.email == "alice@example.com").first()
        assert u is not None
        assert u.region_code_changed_at is None


def _patch_region(headers, code):
    return client.patch("/auth/me", json={"region_code": code}, headers=headers)


def test_first_set_is_free_and_stamps_changed_at():
    h = _register()
    r = _patch_region(h, "DE-BY")
    assert r.status_code == 200
    with SessionLocal() as db:
        u = db.query(User).filter(User.email == "alice@example.com").first()
        assert u.region_code == "DE-BY"
        assert u.region_code_changed_at is not None


def test_change_within_cooldown_is_429():
    h = _register()
    assert _patch_region(h, "DE-BY").status_code == 200
    r = _patch_region(h, "DE-BW")
    assert r.status_code == 429
    assert r.json()["detail"]["error"] == "region_change_cooldown"


def test_change_after_cooldown_is_allowed():
    h = _register()
    assert _patch_region(h, "DE-BY").status_code == 200
    # Backdate the change so the 14-day window has elapsed.
    from app.db.models import now_utc
    with SessionLocal() as db:
        u = db.query(User).filter(User.email == "alice@example.com").first()
        u.region_code_changed_at = now_utc() - timedelta(days=15)
        db.commit()
    r = _patch_region(h, "DE-BW")
    assert r.status_code == 200
    with SessionLocal() as db:
        assert db.query(User).filter(User.email == "alice@example.com").first().region_code == "DE-BW"


def test_invalid_region_is_400():
    h = _register()
    r = _patch_region(h, "XX-ZZ")
    assert r.status_code == 400
    assert r.json()["detail"] == "invalid_region"


def test_clearing_region_is_allowed_without_cooldown():
    h = _register()
    assert _patch_region(h, "DE-BY").status_code == 200
    r = _patch_region(h, "")  # empty string clears = opt out of the battle
    assert r.status_code == 200
    with SessionLocal() as db:
        assert db.query(User).filter(User.email == "alice@example.com").first().region_code is None


def test_clear_then_reset_within_cooldown_is_blocked():
    # Clearing the region must NOT reset the cooldown clock (anti-bandwagon).
    h = _register()
    assert _patch_region(h, "DE-BY").status_code == 200
    assert _patch_region(h, "").status_code == 200          # clear (opt out)
    r = _patch_region(h, "DE-BW")                            # try to hop within 14 days
    assert r.status_code == 429
    assert r.json()["detail"]["error"] == "region_change_cooldown"


def test_setting_same_region_is_noop():
    # Re-submitting the current region is a free no-op (no 429), and does not
    # re-stamp the change timestamp.
    h = _register()
    assert _patch_region(h, "DE-BY").status_code == 200
    with SessionLocal() as db:
        stamp1 = db.query(User).filter(User.email == "alice@example.com").first().region_code_changed_at
    assert _patch_region(h, "DE-BY").status_code == 200      # same code again
    with SessionLocal() as db:
        stamp2 = db.query(User).filter(User.email == "alice@example.com").first().region_code_changed_at
    assert stamp1 == stamp2
