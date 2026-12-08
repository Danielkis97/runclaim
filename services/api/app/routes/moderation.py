from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.models import BetaFeedback, SpectatorRequest, User, UserBlock, UserReport, ZoneCellModel, now_utc
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.rate_limit import limiter

router = APIRouter(prefix="/moderation", tags=["moderation"])


# ----- helpers -------------------------------------------------------------


def blocked_pair_ids(db: Session, user_id: str) -> set[str]:
    """All user ids the given user has blocked OR been blocked by. Used by
    other services (kudos / comments / spectator / friends-feed) as a
    bilateral guard."""
    rows = (
        db.query(UserBlock)
        .filter((UserBlock.blocker_id == user_id) | (UserBlock.blocked_id == user_id))
        .all()
    )
    out: set[str] = set()
    for row in rows:
        out.add(row.blocker_id if row.blocker_id != user_id else row.blocked_id)
    return out


# ----- block ---------------------------------------------------------------


class BlockBody(BaseModel):
    user_id: str = Field(min_length=1, max_length=80)


@router.post("/block", status_code=201)
def block_user(
    payload: BlockBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    if payload.user_id == user.id:
        raise HTTPException(status_code=400, detail="cannot_block_self")
    target = db.get(User, payload.user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="user_not_found")
    existing = (
        db.query(UserBlock)
        .filter(UserBlock.blocker_id == user.id, UserBlock.blocked_id == payload.user_id)
        .first()
    )
    if existing is not None:
        return {"id": existing.id, "already_blocked": True}
    row = UserBlock(blocker_id=user.id, blocked_id=payload.user_id, created_at=now_utc())
    db.add(row)
    db.commit()
    db.refresh(row)
    # A block must sever any live-spectate grant in either direction so the
    # blocked user immediately loses real-time GPS access and disappears from
    # the runner's watcher list.
    db.query(SpectatorRequest).filter(
        ((SpectatorRequest.requester_id == user.id) & (SpectatorRequest.runner_id == payload.user_id))
        | ((SpectatorRequest.requester_id == payload.user_id) & (SpectatorRequest.runner_id == user.id))
    ).delete(synchronize_session=False)
    # A block must also sever any friendship in either direction — otherwise the
    # two stay mutual friends, keep profile / friends-leaderboard visibility, and
    # the blocked user could even re-friend (request_friend now guards that too).
    from app.db.models import Friendship
    db.query(Friendship).filter(
        ((Friendship.requester_id == user.id) & (Friendship.addressee_id == payload.user_id))
        | ((Friendship.requester_id == payload.user_id) & (Friendship.addressee_id == user.id))
    ).delete(synchronize_session=False)
    db.commit()
    return {"id": row.id, "already_blocked": False}


@router.delete("/block/{blocked_user_id}", status_code=204)
def unblock_user(
    blocked_user_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    db.query(UserBlock).filter(
        UserBlock.blocker_id == user.id,
        UserBlock.blocked_id == blocked_user_id,
    ).delete(synchronize_session=False)
    db.commit()
    return Response(status_code=204)


@router.get("/blocks")
def list_blocks(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    rows = db.query(UserBlock).filter(UserBlock.blocker_id == user.id).all()
    if not rows:
        return {"items": []}
    target_ids = [r.blocked_id for r in rows]
    usernames = {u.id: u.username for u in db.query(User).filter(User.id.in_(target_ids)).all()}
    return {
        "items": [
            {
                "id": r.id,
                "blocked_id": r.blocked_id,
                "username": usernames.get(r.blocked_id, "?"),
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


# ----- admin --------------------------------------------------------------


def require_admin(user: User = Depends(get_current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="admin_required")
    return user


@router.get("/admin/reports")
def list_reports(
    status: str = "open",
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    """Admin-only: list reports, default open. Pagination is left to a
    follow-up — at MVP scale a few hundred rows fits in one response."""
    if status not in {"open", "reviewed", "dismissed", "all"}:
        raise HTTPException(status_code=400, detail="invalid_status")
    query = db.query(UserReport).order_by(UserReport.created_at.desc())
    if status != "all":
        query = query.filter(UserReport.status == status)
    rows = query.limit(limit).all()
    user_ids = list({r.reporter_id for r in rows} | {r.reported_id for r in rows})
    usernames = {u.id: u.username for u in db.query(User).filter(User.id.in_(user_ids)).all()}
    return {
        "items": [
            {
                "id": r.id,
                "reporter_id": r.reporter_id,
                "reporter_username": usernames.get(r.reporter_id, "?"),
                "reported_id": r.reported_id,
                "reported_username": usernames.get(r.reported_id, "?"),
                "reason": r.reason,
                "note": r.note,
                "status": r.status,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


class UpdateReportBody(BaseModel):
    status: str = Field(min_length=1, max_length=16)


@router.patch("/admin/reports/{report_id}")
def update_report_status(
    report_id: int,
    payload: UpdateReportBody,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    if payload.status not in {"open", "reviewed", "dismissed"}:
        raise HTTPException(status_code=400, detail="invalid_status")
    row = db.get(UserReport, report_id)
    if row is None:
        raise HTTPException(status_code=404, detail="report_not_found")
    row.status = payload.status
    db.commit()
    return {"id": row.id, "status": row.status}


@router.post("/admin/users/{user_id}/ban", status_code=204)
def ban_user(
    user_id: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> Response:
    """Soft-ban: the account row is kept (email + username stay reserved so
    the banned user cannot re-register), but the account is disabled.

    Effects:
    - is_banned set to True, banned_at timestamped.
    - token_version bumped → every outstanding JWT is immediately invalidated.
    - All territory cells the user owned are reverted to neutral so the map
      is clean (mirrors the cell-revert block in delete_user).
    - Login and every authenticated request will be rejected with 403
      account_banned (guarded in routes/auth.py and services/auth.py).
    """
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="user_not_found")
    if target.is_admin:
        raise HTTPException(status_code=400, detail="cannot_ban_admin")
    target.is_banned = True
    target.banned_at = now_utc()
    target.token_version = (target.token_version or 0) + 1
    for cell in db.query(ZoneCellModel).filter(ZoneCellModel.owner_user_id == target.id).all():
        cell.owner_user_id = None
        cell.status = "neutral"
        cell.captured_activity_id = None
        cell.captured_at = None
        cell.protected_until = None
        cell.last_scored_at = None
    db.commit()
    return Response(status_code=204)


@router.post("/admin/users/{user_id}/unban", status_code=204)
def unban_user(
    user_id: str,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> Response:
    """Lift a soft-ban: clears is_banned + banned_at so the account can log
    in again.  Does not restore territory or sessions — the user simply
    authenticates fresh after unbanning."""
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="user_not_found")
    target.is_banned = False
    target.banned_at = None
    db.commit()
    return Response(status_code=204)


# ----- report --------------------------------------------------------------


REPORT_REASONS = {"harassment", "spam", "cheating", "inappropriate", "other"}


class ReportBody(BaseModel):
    user_id: str = Field(min_length=1, max_length=80)
    reason: str = Field(min_length=1, max_length=64)
    note: str | None = Field(default=None, max_length=500)


class BetaFeedbackBody(BaseModel):
    note: str = Field(min_length=1, max_length=2000)
    app_version: str | None = Field(default=None, max_length=32)
    platform: str | None = Field(default=None, max_length=16)


@router.post("/beta-feedback", status_code=201)
@limiter.limit("10/hour")
def submit_beta_feedback(
    request: Request,
    payload: BetaFeedbackBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Beta-tester feedback (shake-to-report). Same per-user rate limit as
    /report. Surfaced in the admin queue via a separate listing endpoint."""
    row = BetaFeedback(
        user_id=user.id,
        note=payload.note,
        app_version=payload.app_version,
        platform=payload.platform,
        status="open",
        created_at=now_utc(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "status": row.status}


@router.get("/admin/beta-feedback")
def list_beta_feedback(
    status: str = "open",
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    if status not in {"open", "reviewed", "fixed", "all"}:
        raise HTTPException(status_code=400, detail="invalid_status")
    query = db.query(BetaFeedback).order_by(BetaFeedback.created_at.desc())
    if status != "all":
        query = query.filter(BetaFeedback.status == status)
    rows = query.limit(limit).all()
    user_ids = list({r.user_id for r in rows})
    usernames = {u.id: u.username for u in db.query(User).filter(User.id.in_(user_ids)).all()}
    return {
        "items": [
            {
                "id": r.id,
                "user_id": r.user_id,
                "username": usernames.get(r.user_id, "?"),
                "note": r.note,
                "app_version": r.app_version,
                "platform": r.platform,
                "status": r.status,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.post("/report", status_code=201)
@limiter.limit("10/hour")
def report_user(
    request: Request,
    payload: ReportBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    if payload.user_id == user.id:
        raise HTTPException(status_code=400, detail="cannot_report_self")
    if payload.reason not in REPORT_REASONS:
        raise HTTPException(status_code=400, detail="invalid_reason")
    target = db.get(User, payload.user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="user_not_found")
    row = UserReport(
        reporter_id=user.id,
        reported_id=payload.user_id,
        reason=payload.reason,
        note=(payload.note or None),
        status="open",
        created_at=now_utc(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "status": row.status}
