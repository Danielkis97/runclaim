"""OAuth login support for Apple + Google.

Two verification modes:

- ``OAUTH_VERIFY_MODE=stub`` (default): accepts any id_token formatted as
  ``stub:<email>:<subject>``. Used in dev / tests where we don't want to
  reach out to Apple's or Google's servers.
- ``OAUTH_VERIFY_MODE=prod``: validates the id_token against the issuer.
  Apple JWTs are verified via the Apple JWKS endpoint (RS256), Google
  id_tokens are validated by calling the Google ``tokeninfo`` endpoint.

Required env vars in prod mode:
- ``APPLE_BUNDLE_IDS`` — comma-separated list of accepted ``aud`` values
  (the bundle id of the iOS app, optionally the Services ID for web).
- ``GOOGLE_CLIENT_IDS`` — comma-separated list of accepted Google
  OAuth client ids that may issue tokens for this app.

JWKS responses are cached in-process for the duration of Apple's
``max-age`` cache hint (typically 1 day). The cache is intentionally
naive — restart-on-rotate is fine because Apple rotates keys infrequently.
"""

from __future__ import annotations

import os
import time
import uuid
from typing import Any

import httpx
import jwt
from fastapi import HTTPException
from jwt import PyJWKClient
from sqlalchemy.orm import Session

from app.db.models import User, now_utc

ALLOWED_PROVIDERS = {"apple", "google"}

APPLE_ISSUER = "https://appleid.apple.com"
APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys"
GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"
GOOGLE_ALLOWED_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}

# Module-level singleton; PyJWKClient handles its own internal caching of
# fetched keys keyed by `kid`.
_apple_jwks_client: PyJWKClient | None = None


def verify_token(provider: str, id_token: str) -> tuple[str, str]:
    """Returns ``(email, subject)`` if the token is acceptable, else raises 401."""
    if provider not in ALLOWED_PROVIDERS:
        raise HTTPException(status_code=400, detail="unsupported_oauth_provider")
    mode = os.getenv("OAUTH_VERIFY_MODE", "stub").lower()
    if mode == "stub":
        return _verify_stub(id_token)
    if provider == "apple":
        return _verify_apple(id_token)
    return _verify_google(id_token)


def link_or_create_oauth_user(db: Session, provider: str, subject: str, email: str) -> User:
    existing = db.query(User).filter(
        User.oauth_provider == provider, User.oauth_subject == subject
    ).first()
    if existing is not None:
        return existing
    # Email collision: link the existing email-based account instead of
    # creating a duplicate. This is the user-friendliest path — they signed
    # up with email once, now click Apple and we recognise them.
    by_email = db.query(User).filter(User.email == email).first()
    if by_email is not None:
        by_email.oauth_provider = provider
        by_email.oauth_subject = subject
        by_email.updated_at = now_utc()
        db.commit()
        return by_email
    user = User(
        id=str(uuid.uuid4()),
        email=email,
        username=_username_from_email(email),
        display_name=_username_from_email(email),
        password_hash=None,
        oauth_provider=provider,
        oauth_subject=subject,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _verify_stub(id_token: str) -> tuple[str, str]:
    if not id_token.startswith("stub:"):
        raise HTTPException(status_code=401, detail="invalid_oauth_token")
    parts = id_token.split(":", 2)
    if len(parts) != 3 or "@" not in parts[1] or not parts[2]:
        raise HTTPException(status_code=401, detail="invalid_oauth_token")
    return parts[1], parts[2]


def _verify_apple(id_token: str) -> tuple[str, str]:
    audiences = _audiences_from_env("APPLE_BUNDLE_IDS")
    if not audiences:
        raise HTTPException(status_code=501, detail="apple_oauth_production_not_configured")
    try:
        signing_key = _apple_signing_key(id_token)
        decoded = jwt.decode(
            id_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=audiences,
            issuer=APPLE_ISSUER,
            options={"require": ["exp", "iss", "aud", "sub"]},
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="apple_token_expired")
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=401, detail=f"invalid_apple_token: {exc}")
    email = decoded.get("email")
    subject = decoded.get("sub")
    if not email or not subject:
        raise HTTPException(status_code=401, detail="apple_token_missing_claims")
    # Require a verified email, exactly like _verify_google. Without this an
    # Apple token carrying an unverified / attacker-chosen email would be linked
    # by email-equality (link_or_create_oauth_user) into a pre-existing account —
    # an account-takeover vector. Apple sends this as a JSON bool or "true"/"false".
    if decoded.get("email_verified") not in (True, "true"):
        raise HTTPException(status_code=401, detail="apple_email_not_verified")
    return str(email), str(subject)


def _verify_google(id_token: str) -> tuple[str, str]:
    audiences = _audiences_from_env("GOOGLE_CLIENT_IDS")
    if not audiences:
        raise HTTPException(status_code=501, detail="google_oauth_production_not_configured")
    try:
        response = httpx.get(GOOGLE_TOKENINFO_URL, params={"id_token": id_token}, timeout=5.0)
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"google_tokeninfo_unreachable: {exc}")
    if response.status_code != 200:
        raise HTTPException(status_code=401, detail="invalid_google_token")
    payload: dict[str, Any] = response.json()

    if payload.get("aud") not in audiences:
        raise HTTPException(status_code=401, detail="google_token_audience_mismatch")
    if payload.get("iss") not in GOOGLE_ALLOWED_ISSUERS:
        raise HTTPException(status_code=401, detail="google_token_issuer_mismatch")
    exp = int(payload.get("exp") or 0)
    if exp <= int(time.time()):
        raise HTTPException(status_code=401, detail="google_token_expired")
    if payload.get("email_verified") not in (True, "true"):
        raise HTTPException(status_code=401, detail="google_email_not_verified")

    email = payload.get("email")
    subject = payload.get("sub")
    if not email or not subject:
        raise HTTPException(status_code=401, detail="google_token_missing_claims")
    return str(email), str(subject)


def _audiences_from_env(name: str) -> set[str]:
    raw = os.getenv(name, "")
    return {item.strip() for item in raw.split(",") if item.strip()}


def _apple_signing_key(id_token: str):
    global _apple_jwks_client
    if _apple_jwks_client is None:
        _apple_jwks_client = PyJWKClient(APPLE_JWKS_URL, cache_keys=True, lifespan=86400)
    return _apple_jwks_client.get_signing_key_from_jwt(id_token)


def _username_from_email(email: str) -> str:
    base = email.split("@", 1)[0]
    cleaned = "".join(ch for ch in base if ch.isalnum() or ch in "._-")[:40]
    return cleaned or "runner"
