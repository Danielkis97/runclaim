"""Strava OAuth + activity push.

Two verification modes follow the same pattern as ``services/oauth.py``:

- ``STRAVA_VERIFY_MODE=stub`` (default): no network calls. The OAuth ``code``
  must be formatted as ``stub:<athlete_id>``; pushed activities receive a
  synthetic Strava id ``stub-<uuid>``. Lets the full flow run in dev / tests
  without Strava developer credentials.
- ``STRAVA_VERIFY_MODE=prod``: real OAuth2 ``code → token`` exchange against
  ``https://www.strava.com/oauth/token`` and real ``POST /api/v3/activities``
  pushes.

Required env vars in prod mode:

- ``STRAVA_CLIENT_ID`` / ``STRAVA_CLIENT_SECRET`` — issued by Strava when the
  developer app is registered.
- ``STRAVA_REDIRECT_URI`` — must match the one configured in the Strava app.

Strava's activity type mapping is intentionally narrow at MVP: we send
``Run`` for run/jog/loop, ``Walk`` for walk, and ``Run`` as a fallback for
the freeform mode. We don't push GPS streams — only the summary — because
the Strava upload endpoint requires a GPX/TCX file and that's scope creep
for this stub.
"""

from __future__ import annotations

import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.db.models import Activity, StravaLink, now_utc
from app.services.token_crypto import decrypt_token, encrypt_token

STRAVA_OAUTH_AUTHORIZE_URL = "https://www.strava.com/oauth/authorize"
STRAVA_OAUTH_TOKEN_URL = "https://www.strava.com/oauth/token"
STRAVA_ACTIVITIES_URL = "https://www.strava.com/api/v3/activities"

STUB_TOKEN_LIFETIME = timedelta(hours=6)


def build_auth_url(state: str) -> str:
    """Returns the URL the mobile client should open in a webview."""
    mode = _mode()
    if mode == "stub":
        # Surfaced as a hint so the dev/test UI knows what to call connect with.
        return f"stub://strava-auth?state={state}"
    client_id = os.getenv("STRAVA_CLIENT_ID")
    redirect_uri = os.getenv("STRAVA_REDIRECT_URI")
    if not client_id or not redirect_uri:
        raise HTTPException(status_code=501, detail="strava_oauth_production_not_configured")
    query = (
        f"client_id={client_id}"
        f"&redirect_uri={redirect_uri}"
        "&response_type=code"
        "&approval_prompt=auto"
        "&scope=activity:write,activity:read"
        f"&state={state}"
    )
    return f"{STRAVA_OAUTH_AUTHORIZE_URL}?{query}"


def exchange_code_for_link(db: Session, user_id: str, code: str) -> StravaLink:
    athlete_id, access_token, refresh_token, expires_at = _exchange_code(code)
    enc_access = encrypt_token(access_token)
    # refresh_token is stored encrypted but has no read site yet (no token-refresh
    # flow at MVP). When one is added, decrypt it with token_crypto.decrypt_token
    # before use — never store or send it in plaintext.
    enc_refresh = encrypt_token(refresh_token)
    existing = db.query(StravaLink).filter(StravaLink.user_id == user_id).first()
    if existing is not None:
        existing.athlete_id = athlete_id
        existing.access_token = enc_access
        existing.refresh_token = enc_refresh
        existing.expires_at = expires_at
        existing.updated_at = now_utc()
        db.commit()
        db.refresh(existing)
        return existing
    # Athlete-id collision = same Strava account already linked to a different
    # local user. We refuse rather than silently steal the link.
    if db.query(StravaLink).filter(StravaLink.athlete_id == athlete_id).first():
        raise HTTPException(status_code=409, detail="strava_athlete_already_linked")
    link = StravaLink(
        user_id=user_id,
        athlete_id=athlete_id,
        access_token=enc_access,
        refresh_token=enc_refresh,
        expires_at=expires_at,
        auto_push=True,
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return link


def unlink(db: Session, user_id: str) -> bool:
    link = db.query(StravaLink).filter(StravaLink.user_id == user_id).first()
    if link is None:
        return False
    db.delete(link)
    db.commit()
    return True


def get_link(db: Session, user_id: str) -> StravaLink | None:
    return db.query(StravaLink).filter(StravaLink.user_id == user_id).first()


def push_activity(db: Session, user_id: str, activity: Activity) -> str:
    link = get_link(db, user_id)
    if link is None:
        raise HTTPException(status_code=404, detail="strava_not_linked")
    if activity.strava_activity_id:
        # Already pushed — fire-once. A client retry or a manual POST after
        # auto_push has run would otherwise create a SECOND duplicate activity
        # on the athlete's Strava feed and overwrite the original id (losing the
        # reference to the first upload). Return the existing id instead.
        return activity.strava_activity_id
    strava_id = _push_to_strava(link, activity)
    activity.strava_activity_id = strava_id
    db.commit()
    return strava_id


def maybe_auto_push(db: Session, user_id: str, activity: Activity) -> str | None:
    """Best-effort push triggered after a successful capture. Swallows errors
    so a Strava outage can't fail the user's primary activity flow."""
    link = get_link(db, user_id)
    if link is None or not link.auto_push:
        return None
    try:
        return push_activity(db, user_id, activity)
    except Exception:
        return None


def set_auto_push(db: Session, user_id: str, enabled: bool) -> StravaLink:
    link = get_link(db, user_id)
    if link is None:
        raise HTTPException(status_code=404, detail="strava_not_linked")
    link.auto_push = enabled
    link.updated_at = now_utc()
    db.commit()
    db.refresh(link)
    return link


# Internal helpers --------------------------------------------------------


def _mode() -> str:
    return os.getenv("STRAVA_VERIFY_MODE", "stub").lower()


def _exchange_code(code: str) -> tuple[str, str, str, datetime]:
    if _mode() == "stub":
        if not code.startswith("stub:"):
            raise HTTPException(status_code=401, detail="invalid_strava_code")
        athlete_id = code.split(":", 1)[1].strip()
        if not athlete_id:
            raise HTTPException(status_code=401, detail="invalid_strava_code")
        expires = now_utc() + STUB_TOKEN_LIFETIME
        return athlete_id, f"stub-access-{athlete_id}", f"stub-refresh-{athlete_id}", expires

    client_id = os.getenv("STRAVA_CLIENT_ID")
    client_secret = os.getenv("STRAVA_CLIENT_SECRET")
    if not client_id or not client_secret:
        raise HTTPException(status_code=501, detail="strava_oauth_production_not_configured")
    try:
        response = httpx.post(
            STRAVA_OAUTH_TOKEN_URL,
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "code": code,
                "grant_type": "authorization_code",
            },
            timeout=10.0,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"strava_unreachable: {exc}")
    if response.status_code != 200:
        raise HTTPException(status_code=401, detail="invalid_strava_code")
    payload: dict[str, Any] = response.json()
    athlete = payload.get("athlete") or {}
    athlete_id = str(athlete.get("id") or "")
    access_token = payload.get("access_token")
    refresh_token = payload.get("refresh_token")
    expires_at_epoch = payload.get("expires_at")
    if not athlete_id or not access_token or not refresh_token or expires_at_epoch is None:
        raise HTTPException(status_code=502, detail="strava_token_missing_fields")
    expires_at = datetime.fromtimestamp(int(expires_at_epoch), tz=timezone.utc)
    return athlete_id, str(access_token), str(refresh_token), expires_at


def _push_to_strava(link: StravaLink, activity: Activity) -> str:
    if _mode() == "stub":
        return f"stub-{uuid.uuid4().hex[:12]}"

    started_at = activity.started_at
    if started_at.tzinfo is None:
        started_at = started_at.replace(tzinfo=timezone.utc)
    payload = {
        "name": _strava_name(activity),
        "type": _strava_type(activity.type),
        "start_date_local": started_at.isoformat().replace("+00:00", "Z"),
        "elapsed_time": int(activity.duration_seconds),
        "distance": float(activity.distance_m),
        "description": "Uploaded by RunClaim",
    }
    try:
        response = httpx.post(
            STRAVA_ACTIVITIES_URL,
            headers={"Authorization": f"Bearer {decrypt_token(link.access_token)}"},
            data=payload,
            timeout=10.0,
        )
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"strava_push_unreachable: {exc}")
    if response.status_code not in (200, 201):
        raise HTTPException(status_code=502, detail=f"strava_push_failed_{response.status_code}")
    body = response.json()
    strava_id = body.get("id")
    if not strava_id:
        raise HTTPException(status_code=502, detail="strava_push_missing_id")
    return str(strava_id)


def _strava_type(activity_type: str) -> str:
    lower = (activity_type or "").lower()
    if "walk" in lower:
        return "Walk"
    return "Run"


def _strava_name(activity: Activity) -> str:
    km = (activity.distance_m or 0) / 1000.0
    return f"RunClaim · {km:.2f} km"
