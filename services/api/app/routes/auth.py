from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import User
from app.services.rate_limit import limiter, user_or_ip_key
from app.db.session import get_db
from app.schemas.auth import (
    ChangePasswordRequest,
    ConfirmDeletionRequest,
    ForgotPasswordRequest,
    LoginRequest,
    OAuthLoginRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    UpdateMeRequest,
)
from app.services.oauth import link_or_create_oauth_user, verify_token
from app.services.auth import (
    change_user_password,
    confirm_account_deletion,
    create_access_token,
    delete_user,
    get_current_user,
    hash_password,
    request_account_deletion,
    request_password_reset,
    reset_password_with_token,
    update_user_profile,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse)
@limiter.limit("10/hour")
def register(request: Request, payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    if not payload.age_confirmed:
        raise HTTPException(status_code=400, detail="age_confirmation_required")
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=409, detail="email_already_registered")
    if db.query(User).filter(User.username == payload.username).first():
        raise HTTPException(status_code=409, detail="username_already_registered")
    user = User(id=str(uuid.uuid4()), email=payload.email, username=payload.username, display_name=payload.username, password_hash=hash_password(payload.password))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.query(User).filter(User.email == payload.email).first()
        raise HTTPException(status_code=409, detail="email_already_registered" if existing else "username_already_registered")
    db.refresh(user)
    return _token(user)


@router.post("/login", response_model=TokenResponse)
@limiter.limit("20/5minute")
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="invalid_credentials")
    # Check ban only after verifying the password so we don't reveal ban
    # status on a wrong-password attempt (timing still leaks for the
    # right password, but the detail string doesn't confirm existence).
    if user.is_banned:
        raise HTTPException(status_code=403, detail="account_banned")
    return _token(user)


@router.get("/me")
def me(user: User = Depends(get_current_user)) -> dict:
    return _user(user)


@router.patch("/me")
def update_me(payload: UpdateMeRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    update_user_profile(db, user, payload)
    return _user(user)


@router.post("/change-password", response_model=TokenResponse)
@limiter.limit("10/hour", key_func=user_or_ip_key)
def change_password(request: Request, payload: ChangePasswordRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> TokenResponse:
    user = change_user_password(db, user, payload)
    return _token(user)


@router.post("/forgot-password", status_code=202)
@limiter.limit("5/hour")
def forgot_password(request: Request, payload: ForgotPasswordRequest, db: Session = Depends(get_db)) -> Response:
    # Never leak whether the email exists: respond 202 either way.
    request_password_reset(db, payload.email)
    return Response(status_code=202)


@router.post("/reset-password")
@limiter.limit("10/hour")
def reset_password(request: Request, payload: ResetPasswordRequest, db: Session = Depends(get_db)) -> dict[str, bool]:
    reset_password_with_token(db, payload)
    return {"ok": True}


@router.post("/oauth/{provider}", response_model=TokenResponse)
@limiter.limit("20/5minute")
def oauth_login(request: Request, provider: str, payload: OAuthLoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    email, subject = verify_token(provider, payload.id_token)
    user = link_or_create_oauth_user(db, provider, subject, email)
    if user.is_banned:
        raise HTTPException(status_code=403, detail="account_banned")
    return _token(user)


@router.post("/me/request-deletion", status_code=202)
def request_deletion(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    """Issues a confirmation token + emails the user. Always 202 so a
    rate-limit attacker can't probe the response shape."""
    request_account_deletion(db, user)
    return Response(status_code=202)


@router.post("/me/confirm-deletion", status_code=204)
def confirm_deletion(
    payload: ConfirmDeletionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    confirm_account_deletion(db, user, payload)
    return Response(status_code=204)


@router.delete("/me", status_code=204)
def delete_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    """Legacy: direct deletion without email confirmation. Kept for tests
    and admin scripts; the mobile app uses the two-step request +
    confirm flow above."""
    delete_user(db, user)
    return Response(status_code=204)


@router.post("/logout")
def logout(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict[str, bool]:
    # Revoke this user's outstanding tokens by bumping the revocation counter.
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    return {"ok": True}


def _token(user: User) -> TokenResponse:
    return TokenResponse(access_token=create_access_token(user.id, user.token_version), user=_user(user))


def _user(user: User) -> dict:
    privacy_defaults: dict | None = None
    if user.privacy_defaults:
        try:
            privacy_defaults = json.loads(user.privacy_defaults)
        except (ValueError, TypeError):
            privacy_defaults = None
    return {
        "id": user.id,
        "email": user.email,
        "username": user.username,
        "display_name": user.display_name,
        "movement_level": user.movement_level,
        "privacy_mode": user.privacy_mode,
        "onboarding_complete": bool(user.onboarding_complete),
        "privacy_defaults": privacy_defaults,
        "tracking_profile": user.tracking_profile,
        "avatar_url": user.avatar_url,
        "anonymous_leaderboard": bool(user.anonymous_leaderboard),
        "allow_spectators": bool(user.allow_spectators),
        "show_public_stats": bool(user.show_public_stats),
        "gps_retention_days": user.gps_retention_days,
        "weight_kg": user.weight_kg,
        "height_cm": user.height_cm,
        "birth_year": user.birth_year,
        "weekly_distance_goal_m": user.weekly_distance_goal_m,
        "weekly_run_count_goal": user.weekly_run_count_goal,
        "region_code": user.region_code,
        "team_color": user.team_color,
        "team_color_changed_at": user.team_color_changed_at.isoformat() if user.team_color_changed_at else None,
        "muted_push_categories": user.muted_push_categories,
        "bio": user.bio,
        "pinned_activity_id": user.pinned_activity_id,
        "is_admin": bool(user.is_admin),
    }
