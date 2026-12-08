from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.models import Activity, User
from app.db.session import get_db
from app.schemas.strava import (
    StravaAuthUrlResponse,
    StravaAutoPushRequest,
    StravaConnectRequest,
    StravaLinkResponse,
    StravaPushResponse,
)
from app.services import strava as strava_service
from app.services.auth import get_current_user

router = APIRouter(prefix="/strava", tags=["strava"])


@router.get("/auth-url", response_model=StravaAuthUrlResponse)
def get_auth_url(_: User = Depends(get_current_user)) -> StravaAuthUrlResponse:
    import os
    state = secrets.token_urlsafe(16)
    url = strava_service.build_auth_url(state)
    return StravaAuthUrlResponse(url=url, mode=os.getenv("STRAVA_VERIFY_MODE", "stub").lower())


@router.post("/connect", response_model=StravaLinkResponse)
def connect(
    payload: StravaConnectRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> StravaLinkResponse:
    link = strava_service.exchange_code_for_link(db, user.id, payload.code)
    return StravaLinkResponse(
        linked=True,
        athlete_id=link.athlete_id,
        auto_push=link.auto_push,
        expires_at=link.expires_at,
    )


@router.delete("/disconnect")
def disconnect(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, bool]:
    removed = strava_service.unlink(db, user.id)
    return {"removed": removed}


@router.get("/status", response_model=StravaLinkResponse)
def status(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> StravaLinkResponse:
    link = strava_service.get_link(db, user.id)
    if link is None:
        return StravaLinkResponse(linked=False)
    return StravaLinkResponse(
        linked=True,
        athlete_id=link.athlete_id,
        auto_push=link.auto_push,
        expires_at=link.expires_at,
    )


@router.patch("/auto-push", response_model=StravaLinkResponse)
def set_auto_push(
    payload: StravaAutoPushRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> StravaLinkResponse:
    link = strava_service.set_auto_push(db, user.id, payload.enabled)
    return StravaLinkResponse(
        linked=True,
        athlete_id=link.athlete_id,
        auto_push=link.auto_push,
        expires_at=link.expires_at,
    )


@router.post("/push/{activity_id}", response_model=StravaPushResponse)
def push_activity(
    activity_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> StravaPushResponse:
    # Accept either the raw id or the user-prefixed form used elsewhere in the API.
    candidates = [activity_id, f"{user.id}:{activity_id}"]
    activity = (
        db.query(Activity)
        .filter(Activity.id.in_(candidates), Activity.user_id == user.id)
        .first()
    )
    if activity is None:
        raise HTTPException(status_code=404, detail="activity_not_found")
    strava_id = strava_service.push_activity(db, user.id, activity)
    return StravaPushResponse(strava_activity_id=strava_id)
