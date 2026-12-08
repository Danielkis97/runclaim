from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core import config
from app.db.models import (
    AccountDeletionToken,
    Activity,
    CaptureEventModel,
    DetectedZoneModel,
    Kudo,
    LeaderboardEntryModel,
    PasswordResetToken,
    PointEventModel,
    PrivacyZoneModel,
    PushToken,
    User,
    ZoneCellModel,
    now_utc,
)
from app.db.session import get_db
from app.repositories.activity_repository import get_or_create_user
from app.schemas.auth import ChangePasswordRequest, ConfirmDeletionRequest, ResetPasswordRequest, UpdateMeRequest
from app.services.email_service import send_deletion_link, send_reset_link
from sqlalchemy.exc import IntegrityError

bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 200_000).hex()
    return f"pbkdf2_sha256${salt}${digest}"


def verify_password(password: str, password_hash: str | None) -> bool:
    if not password_hash:
        return False
    method, salt, expected = password_hash.split("$")
    if method != "pbkdf2_sha256":
        return False
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 200_000).hex()
    return hmac.compare_digest(digest, expected)


def create_access_token(user_id: str, token_version: int = 0) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": user_id,
        "tv": int(token_version),
        "exp": int((datetime.now(timezone.utc) + timedelta(minutes=config.JWT_EXPIRE_MINUTES)).timestamp()),
    }
    signing_input = f"{_b64(header)}.{_b64(payload)}"
    signature = hmac.new(_secret(), signing_input.encode(), hashlib.sha256).digest()
    return f"{signing_input}.{base64.urlsafe_b64encode(signature).rstrip(b'=').decode()}"


def decode_access_token_claims(token: str) -> dict:
    try:
        header, payload, signature = token.split(".")
        expected = base64.urlsafe_b64encode(hmac.new(_secret(), f"{header}.{payload}".encode(), hashlib.sha256).digest()).rstrip(b"=").decode()
        if not hmac.compare_digest(signature, expected):
            raise ValueError
        data = json.loads(_unb64(payload))
        if int(data["exp"]) < int(datetime.now(timezone.utc).timestamp()):
            raise ValueError
        return data
    except Exception as exc:
        raise HTTPException(status_code=401, detail="invalid_token") from exc


def decode_access_token(token: str) -> str:
    return str(decode_access_token_claims(token)["sub"])


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials:
        claims = decode_access_token_claims(credentials.credentials)
        user = db.get(User, str(claims["sub"]))
        if user is not None:
            # Tokens minted before token_version existed carry no "tv" claim and
            # default to 0, matching a never-revoked user (token_version 0). No
            # production users exist, so there is no stale token to worry about.
            if int(claims.get("tv") or 0) != int(user.token_version or 0):
                raise HTTPException(status_code=401, detail="token_revoked")
            # Defense-in-depth: the ban bumps token_version so existing tokens
            # are already rejected above, but hard-stop here as well so any
            # path that mints or accepts a token for a banned account is caught.
            if user.is_banned:
                raise HTTPException(status_code=403, detail="account_banned")
            return user
    if os.getenv("ALLOW_DEV_USER_FALLBACK", str(config.ALLOW_DEV_USER_FALLBACK)).lower() == "true":
        return get_or_create_user(db, "dev-user")
    raise HTTPException(status_code=401, detail="authentication_required")


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User | None:
    if not credentials:
        return None
    # Same revocation check as get_current_user: a valid-signature token whose
    # tv no longer matches (logout / password change / reset) yields no user.
    # decode_access_token_claims still raises 401 on a bad signature / expiry.
    claims = decode_access_token_claims(credentials.credentials)
    user = db.get(User, str(claims["sub"]))
    if user is None:
        return None
    if int(claims.get("tv") or 0) != int(user.token_version or 0):
        return None
    if user.is_banned:
        # Same hard-stop as get_current_user — a banned account is never an
        # optional "logged-in" user, so any future public route using this
        # dependency treats them as anonymous rather than active.
        return None
    return user


def update_user_profile(db: Session, user: User, payload: UpdateMeRequest) -> User:
    email_changed = payload.email is not None and payload.email != user.email
    username_changed = payload.username is not None and payload.username != user.username
    if email_changed:
        if db.query(User).filter(User.email == payload.email, User.id != user.id).first():
            raise HTTPException(status_code=409, detail="email_already_registered")
        user.email = payload.email
    if username_changed:
        if db.query(User).filter(User.username == payload.username, User.id != user.id).first():
            raise HTTPException(status_code=409, detail="username_already_registered")
        user.username = payload.username
    if payload.display_name is not None:
        user.display_name = payload.display_name
    if payload.movement_level is not None:
        user.movement_level = payload.movement_level
    if payload.onboarding_complete is not None:
        user.onboarding_complete = payload.onboarding_complete
    if payload.privacy_defaults is not None:
        user.privacy_defaults = payload.privacy_defaults.model_dump_json()
    if payload.tracking_profile is not None:
        user.tracking_profile = payload.tracking_profile
    if payload.avatar_url is not None:
        # Empty string clears the avatar; anything else is stored verbatim.
        user.avatar_url = payload.avatar_url or None
    if payload.anonymous_leaderboard is not None:
        user.anonymous_leaderboard = payload.anonymous_leaderboard
    if payload.allow_spectators is not None:
        user.allow_spectators = payload.allow_spectators
    if payload.show_public_stats is not None:
        user.show_public_stats = payload.show_public_stats
    if payload.gps_retention_days is not None:
        user.gps_retention_days = payload.gps_retention_days
    if payload.weight_kg is not None:
        user.weight_kg = payload.weight_kg
    if payload.height_cm is not None:
        user.height_cm = payload.height_cm
    if payload.birth_year is not None:
        user.birth_year = payload.birth_year
    if payload.weekly_distance_goal_m is not None:
        user.weekly_distance_goal_m = payload.weekly_distance_goal_m
    if payload.weekly_run_count_goal is not None:
        user.weekly_run_count_goal = payload.weekly_run_count_goal
    if payload.region_code is not None:
        if payload.region_code:
            from app.services.regions import assign_home_region
            assign_home_region(user, payload.region_code)
        else:
            user.region_code = None  # empty string clears = opt out of the battle, no cooldown
    if payload.team_color is not None:
        from app.services.teams import assign_team_color
        assign_team_color(user, payload.team_color)
    if payload.muted_push_categories is not None:
        user.muted_push_categories = payload.muted_push_categories or None
    if payload.bio is not None:
        user.bio = payload.bio or None
    if payload.pinned_activity_id is not None:
        pinned = payload.pinned_activity_id or None
        if pinned is not None and db.query(Activity).filter(Activity.id == pinned, Activity.user_id == user.id).first() is None:
            raise HTTPException(status_code=400, detail="pinned_activity_not_found")
        user.pinned_activity_id = pinned
    user.updated_at = now_utc()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="email_already_registered" if email_changed else "username_already_registered")
    db.refresh(user)
    return user


def change_user_password(db: Session, user: User, payload: ChangePasswordRequest) -> User:
    if not verify_password(payload.old_password, user.password_hash):
        raise HTTPException(status_code=400, detail="invalid_old_password")
    user.password_hash = hash_password(payload.new_password)
    # Revoke every other outstanding session. The caller mints a fresh token
    # for the current session from the new token_version.
    user.token_version = (user.token_version or 0) + 1
    user.updated_at = now_utc()
    db.commit()
    db.refresh(user)
    return user


def request_password_reset(db: Session, email: str) -> None:
    """Issue a single-use reset token + send the link. Always returns
    silently — callers must respond 202 regardless of whether the email
    matched a user, so we do not leak existence."""
    from datetime import timedelta
    import secrets

    user = db.query(User).filter(User.email == email).first()
    if user is None:
        return
    token = secrets.token_urlsafe(32)
    db.add(
        PasswordResetToken(
            token=token,
            user_id=user.id,
            expires_at=now_utc() + timedelta(hours=1),
            created_at=now_utc(),
        )
    )
    db.commit()
    send_reset_link(email, token)


def reset_password_with_token(db: Session, payload: ResetPasswordRequest) -> None:
    from datetime import timezone

    row = db.query(PasswordResetToken).filter(PasswordResetToken.token == payload.token).first()
    if row is None or row.used_at is not None:
        raise HTTPException(status_code=400, detail="invalid_or_used_token")
    # SQLite drops the tz on read even though the column is DateTime(timezone=True),
    # so coerce back to UTC before comparing against tz-aware now_utc().
    expires_at = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now_utc():
        raise HTTPException(status_code=400, detail="token_expired")
    # Atomically claim the token BEFORE touching the password. The read/check
    # above is a check-then-act race: two concurrent requests with the same
    # token both observe used_at IS NULL and would both reset the password (an
    # attacker who knows the token could race the legitimate user to set their
    # own). A conditional UPDATE that only matches while used_at IS NULL lets
    # exactly one request win; the loser matches 0 rows and is rejected.
    claimed = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token == payload.token, PasswordResetToken.used_at.is_(None))
        .update({PasswordResetToken.used_at: now_utc()}, synchronize_session=False)
    )
    if not claimed:
        db.rollback()
        raise HTTPException(status_code=400, detail="invalid_or_used_token")
    user = db.get(User, row.user_id)
    if user is None:
        db.rollback()
        raise HTTPException(status_code=400, detail="invalid_or_used_token")
    user.password_hash = hash_password(payload.new_password)
    # A reset means the user may be locked out / compromised — revoke all
    # outstanding sessions. There is no current session to preserve here.
    user.token_version = (user.token_version or 0) + 1
    user.updated_at = now_utc()
    db.commit()


def request_account_deletion(db: Session, user: User) -> None:
    """Issue an account-deletion token + send the confirmation email. The
    caller is already authenticated, but we still gate the actual destruction
    behind a token so a stolen device session cannot wipe the account."""
    from datetime import timedelta
    import secrets

    if user.email is None:
        # OAuth-only user without an email on file: cannot send confirmation.
        # Fall back to immediate deletion since the auth already proves intent.
        delete_user(db, user)
        return
    token = secrets.token_urlsafe(32)
    db.add(
        AccountDeletionToken(
            token=token,
            user_id=user.id,
            expires_at=now_utc() + timedelta(hours=1),
            created_at=now_utc(),
        )
    )
    db.commit()
    send_deletion_link(user.email, token)


def confirm_account_deletion(db: Session, user: User, payload: ConfirmDeletionRequest) -> None:
    from datetime import timezone

    row = db.query(AccountDeletionToken).filter(AccountDeletionToken.token == payload.token).first()
    if row is None or row.used_at is not None:
        raise HTTPException(status_code=400, detail="invalid_or_used_token")
    if row.user_id != user.id:
        raise HTTPException(status_code=400, detail="invalid_or_used_token")
    expires_at = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=timezone.utc)
    if expires_at < now_utc():
        raise HTTPException(status_code=400, detail="token_expired")
    # Atomically claim the token BEFORE destroying anything. The read/check
    # above is a check-then-act race: two concurrent confirm-deletion requests
    # with the same token both observe used_at IS NULL and would both run
    # delete_user (the second on already-deleted rows). A conditional UPDATE
    # that only matches while used_at IS NULL lets exactly one request win; the
    # loser matches 0 rows and is rejected — mirroring reset_password_with_token.
    claimed = (
        db.query(AccountDeletionToken)
        .filter(AccountDeletionToken.token == payload.token, AccountDeletionToken.used_at.is_(None))
        .update({AccountDeletionToken.used_at: now_utc()}, synchronize_session=False)
    )
    if not claimed:
        db.rollback()
        raise HTTPException(status_code=400, detail="invalid_or_used_token")
    # delete_user wipes the token row anyway as part of the cascade; the claim
    # above is purely the race guard so only one request reaches this point.
    delete_user(db, user)


def delete_user(db: Session, user: User) -> None:
    """Erase every row that references this user, then the user itself.

    This is deliberately exhaustive and DB-agnostic: it does NOT rely on
    ``ON DELETE CASCADE`` firing, because SQLite (dev/test) does not enforce
    foreign keys by default, so the cascade is a no-op there. Listing every
    child table explicitly keeps the GDPR deletion complete on SQLite and
    Postgres alike. ``zone_cells`` are relinquished to neutral rather than
    deleted — the territory grid persists, just without an owner.
    """
    from app.db.models import (
        ActivityTag,
        BetaFeedback,
        Friendship,
        GpsPointModel,
        GroupCaptureCredit,
        LivePosition,
        NotificationLog,
        PlannedWorkout,
        RunGroup,
        RunGroupMember,
        SavedRoute,
        SpectatorRequest,
        StravaLink,
        UserBlock,
        UserChallenge,
        UserChallengeMember,
        UserReport,
    )

    user_id = user.id
    activity_ids = [row[0] for row in db.query(Activity.id).filter(Activity.user_id == user_id).all()]
    capture_event_ids = [row[0] for row in db.query(CaptureEventModel.id).filter(CaptureEventModel.user_id == user_id).all()]
    owned_group_ids = [row[0] for row in db.query(RunGroup.id).filter(RunGroup.creator_id == user_id).all()]
    owned_challenge_ids = [row[0] for row in db.query(UserChallenge.id).filter(UserChallenge.creator_id == user_id).all()]

    def _del(query) -> None:
        query.delete(synchronize_session=False)

    # --- auth / tokens / integrations ---
    _del(db.query(AccountDeletionToken).filter(AccountDeletionToken.user_id == user_id))
    _del(db.query(PasswordResetToken).filter(PasswordResetToken.user_id == user_id))
    _del(db.query(PushToken).filter(PushToken.user_id == user_id))
    _del(db.query(StravaLink).filter(StravaLink.user_id == user_id))

    # --- social: kudos (mine + on my activities), friendships, blocks,
    #     reports, spectator grants, notifications, beta feedback, live pos ---
    _del(db.query(Kudo).filter(Kudo.user_id == user_id))
    if activity_ids:
        _del(db.query(Kudo).filter(Kudo.activity_id.in_(activity_ids)))
    _del(db.query(Friendship).filter((Friendship.requester_id == user_id) | (Friendship.addressee_id == user_id)))
    _del(db.query(UserBlock).filter((UserBlock.blocker_id == user_id) | (UserBlock.blocked_id == user_id)))
    _del(db.query(UserReport).filter((UserReport.reporter_id == user_id) | (UserReport.reported_id == user_id)))
    _del(db.query(SpectatorRequest).filter((SpectatorRequest.requester_id == user_id) | (SpectatorRequest.runner_id == user_id)))
    _del(db.query(NotificationLog).filter(NotificationLog.user_id == user_id))
    _del(db.query(BetaFeedback).filter(BetaFeedback.user_id == user_id))
    _del(db.query(LivePosition).filter(LivePosition.user_id == user_id))

    # --- group runs: co-capture credits, membership, groups I created ---
    _del(db.query(GroupCaptureCredit).filter(GroupCaptureCredit.co_user_id == user_id))
    if capture_event_ids:
        _del(db.query(GroupCaptureCredit).filter(GroupCaptureCredit.capture_event_id.in_(capture_event_ids)))
    _del(db.query(RunGroupMember).filter(RunGroupMember.user_id == user_id))
    if owned_group_ids:
        _del(db.query(GroupCaptureCredit).filter(GroupCaptureCredit.group_id.in_(owned_group_ids)))
        _del(db.query(RunGroupMember).filter(RunGroupMember.group_id.in_(owned_group_ids)))
        _del(db.query(RunGroup).filter(RunGroup.id.in_(owned_group_ids)))

    # --- user-created challenges: my membership + challenges I created ---
    _del(db.query(UserChallengeMember).filter(UserChallengeMember.user_id == user_id))
    if owned_challenge_ids:
        _del(db.query(UserChallengeMember).filter(UserChallengeMember.challenge_id.in_(owned_challenge_ids)))
        _del(db.query(UserChallenge).filter(UserChallenge.id.in_(owned_challenge_ids)))

    # --- planning / routes / tags ---
    _del(db.query(PlannedWorkout).filter(PlannedWorkout.user_id == user_id))
    _del(db.query(SavedRoute).filter(SavedRoute.user_id == user_id))
    _del(db.query(ActivityTag).filter(ActivityTag.user_id == user_id))
    if activity_ids:
        _del(db.query(ActivityTag).filter(ActivityTag.activity_id.in_(activity_ids)))

    # --- scoring / leaderboards / captures / privacy zones ---
    _del(db.query(PointEventModel).filter(PointEventModel.user_id == user_id))
    _del(db.query(LeaderboardEntryModel).filter(LeaderboardEntryModel.user_id == user_id))
    _del(db.query(CaptureEventModel).filter(CaptureEventModel.user_id == user_id))
    # CaptureEventModel.previous_owner_id / new_owner_id are plain String columns
    # (no FK, no cascade), so deleting the user above leaves rows AUTHORED BY
    # OTHER users that still point at the now-deleted id — a dangling reference
    # the GDPR erasure is supposed to remove. Scrub them without destroying the
    # other user's record:
    #   • new_owner_id == user: only "no-transfer" events remain here now (the
    #     deleted user's cell that another runner ran over but was blocked /
    #     hit a private cell). Ownership never moved, so there is no successful
    #     capture or group credit attached — delete these failed-attempt rows.
    #   • previous_owner_id == user: another runner's takeover-from-this-user
    #     record. Keep the event but null the pointer so it no longer names the
    #     deleted user.
    _del(db.query(CaptureEventModel).filter(CaptureEventModel.new_owner_id == user_id))
    db.query(CaptureEventModel).filter(CaptureEventModel.previous_owner_id == user_id).update(
        {CaptureEventModel.previous_owner_id: None}, synchronize_session=False
    )
    _del(db.query(PrivacyZoneModel).filter(PrivacyZoneModel.user_id == user_id))

    # --- territory: relinquish owned cells back to neutral (cells persist) ---
    for cell in db.query(ZoneCellModel).filter(ZoneCellModel.owner_user_id == user_id).all():
        cell.owner_user_id = None
        cell.status = "neutral"
        cell.captured_activity_id = None
        cell.captured_at = None
        cell.protected_until = None
        cell.last_scored_at = None
        cell.privacy_status = None  # owner-scoped — don't leak the deleted user's "private" flag to the next owner

    # --- activities + their gps / detected-zone children ---
    if activity_ids:
        _del(db.query(GpsPointModel).filter(GpsPointModel.activity_id.in_(activity_ids)))
        _del(db.query(DetectedZoneModel).filter(DetectedZoneModel.activity_id.in_(activity_ids)))
    _del(db.query(DetectedZoneModel).filter(DetectedZoneModel.user_id == user_id))
    _del(db.query(Activity).filter(Activity.user_id == user_id))

    db.delete(user)
    db.commit()


def _secret() -> bytes:
    return os.getenv("JWT_SECRET", config.JWT_SECRET).encode()


def _b64(data: dict) -> str:
    return base64.urlsafe_b64encode(json.dumps(data, separators=(",", ":")).encode()).rstrip(b"=").decode()


def _unb64(value: str) -> str:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4)).decode()
