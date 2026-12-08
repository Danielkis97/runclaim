from __future__ import annotations

import pytest

from app.core.config import assert_production_safe


def test_dev_default_secret_is_allowed(monkeypatch):
    # Default environment (development) tolerates the dev secret + toggles.
    monkeypatch.delenv("ENVIRONMENT", raising=False)
    monkeypatch.setenv("JWT_SECRET", "dev-change-me")
    monkeypatch.setenv("ALLOW_DEV_USER_FALLBACK", "true")
    assert_production_safe()  # must not raise


def test_production_default_secret_raises(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "dev-change-me")
    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        assert_production_safe()


def test_production_short_secret_raises(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "tooshort")
    with pytest.raises(RuntimeError, match="32"):
        assert_production_safe()


def test_production_empty_secret_raises(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "")
    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        assert_production_safe()


def test_production_strong_secret_ok(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "a-real-long-random-production-secret")
    monkeypatch.delenv("ALLOW_DEV_USER_FALLBACK", raising=False)
    monkeypatch.delenv("DEV_NO_ACTIVITY_LIMITS", raising=False)
    monkeypatch.setenv("OAUTH_VERIFY_MODE", "prod")
    assert_production_safe()  # must not raise


def test_production_dev_user_fallback_raises(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "a-real-long-random-production-secret")
    monkeypatch.setenv("ALLOW_DEV_USER_FALLBACK", "true")
    with pytest.raises(RuntimeError, match="ALLOW_DEV_USER_FALLBACK"):
        assert_production_safe()


def test_production_no_activity_limits_raises(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "a-real-long-random-production-secret")
    monkeypatch.delenv("ALLOW_DEV_USER_FALLBACK", raising=False)
    monkeypatch.setenv("DEV_NO_ACTIVITY_LIMITS", "1")
    with pytest.raises(RuntimeError, match="DEV_NO_ACTIVITY_LIMITS"):
        assert_production_safe()


def test_production_stub_oauth_raises(monkeypatch):
    # OAUTH_VERIFY_MODE=stub accepts a forged id_token (stub:<email>:<subject>),
    # so it must never run in production.
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "a-real-long-random-production-secret")
    monkeypatch.delenv("ALLOW_DEV_USER_FALLBACK", raising=False)
    monkeypatch.delenv("DEV_NO_ACTIVITY_LIMITS", raising=False)
    monkeypatch.setenv("OAUTH_VERIFY_MODE", "stub")
    with pytest.raises(RuntimeError, match="OAUTH_VERIFY_MODE"):
        assert_production_safe()


def test_production_unset_oauth_mode_raises(monkeypatch):
    # Unset defaults to stub — must also be rejected in production.
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "a-real-long-random-production-secret")
    monkeypatch.delenv("ALLOW_DEV_USER_FALLBACK", raising=False)
    monkeypatch.delenv("DEV_NO_ACTIVITY_LIMITS", raising=False)
    monkeypatch.delenv("OAUTH_VERIFY_MODE", raising=False)
    with pytest.raises(RuntimeError, match="OAUTH_VERIFY_MODE"):
        assert_production_safe()


def test_production_prod_oauth_ok(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", "a-real-long-random-production-secret")
    monkeypatch.delenv("ALLOW_DEV_USER_FALLBACK", raising=False)
    monkeypatch.delenv("DEV_NO_ACTIVITY_LIMITS", raising=False)
    monkeypatch.setenv("OAUTH_VERIFY_MODE", "prod")
    assert_production_safe()  # must not raise
