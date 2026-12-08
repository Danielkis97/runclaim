"""User-created challenges.

A user creates a challenge with a metric (distance / captures / activities /
streak_days), a target, and a date window. Other users join — the creator
is auto-joined. Progress per member is computed on-read from existing
tables (Activity / CaptureEventModel) so we never store derived data.

Leaderboard ordering: highest progress first. Completed (>=100%) sorts
above in-progress on ties of progress; ties between completed members
fall back to who joined earliest.
"""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import (
    Activity,
    CaptureEventModel,
    User,
    UserChallenge,
    UserChallengeMember,
    now_utc,
)
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.fitness import streak
from app.services.region_battle import COUNTED_CAPTURE_TYPES

router = APIRouter(prefix="/challenges", tags=["challenges"])

VALID_METRICS = {"distance_m", "captures", "activities", "streak_days"}
MAX_WINDOW_DAYS = 365


class CreateChallengeBody(BaseModel):
    title: str = Field(min_length=3, max_length=80)
    metric: str = Field(min_length=1, max_length=32)
    target: float = Field(gt=0, le=10_000_000)
    starts_at: datetime
    ends_at: datetime


def _ensure_aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def _validate_window(starts_at: datetime, ends_at: datetime) -> None:
    if ends_at <= starts_at:
        raise HTTPException(status_code=400, detail="ends_before_start")
    delta = (ends_at - starts_at).days
    if delta > MAX_WINDOW_DAYS:
        raise HTTPException(status_code=400, detail="window_too_long")


def _progress_for_member(db: Session, challenge: UserChallenge, user_id: str) -> float:
    """Returns the raw current value for the member against this metric.
    Window is half-open [starts_at, ends_at). All counts are filtered to
    activities the user analysed successfully."""
    if challenge.metric == "distance_m":
        total = (
            db.query(Activity)
            .filter(
                Activity.user_id == user_id,
                Activity.analysis_status != "error",
                Activity.started_at >= challenge.starts_at,
                Activity.started_at < challenge.ends_at,
            )
            .all()
        )
        return float(sum(a.distance_m or 0 for a in total))
    if challenge.metric == "captures":
        # Only REAL captures count — neutral + takeover. Blocked / refresh /
        # private events also live in capture_events, so without this filter a
        # member could "progress" a captures challenge by attacking protected
        # cells or re-refreshing their own. Mirrors the leaderboard / region
        # battle definition (COUNTED_CAPTURE_TYPES).
        return float(
            db.query(CaptureEventModel)
            .join(Activity, CaptureEventModel.activity_id == Activity.id)
            .filter(
                CaptureEventModel.user_id == user_id,
                CaptureEventModel.capture_type.in_(COUNTED_CAPTURE_TYPES),
                Activity.started_at >= challenge.starts_at,
                Activity.started_at < challenge.ends_at,
            )
            .count()
        )
    if challenge.metric == "activities":
        return float(
            db.query(Activity)
            .filter(
                Activity.user_id == user_id,
                Activity.analysis_status != "error",
                Activity.started_at >= challenge.starts_at,
                Activity.started_at < challenge.ends_at,
            )
            .count()
        )
    if challenge.metric == "streak_days":
        return float(streak(db, user_id, today=challenge.ends_at.date()).current_days)
    return 0.0


def _serialize(db: Session, challenge: UserChallenge, *, with_members: bool = False) -> dict:
    base = {
        "id": challenge.id,
        "title": challenge.title,
        "metric": challenge.metric,
        "target": challenge.target,
        "starts_at": challenge.starts_at.isoformat(),
        "ends_at": challenge.ends_at.isoformat(),
        "creator_id": challenge.creator_id,
        "created_at": challenge.created_at.isoformat(),
    }
    if with_members:
        members = (
            db.query(UserChallengeMember)
            .filter(UserChallengeMember.challenge_id == challenge.id)
            .order_by(UserChallengeMember.joined_at.asc())
            .all()
        )
        user_ids = [m.user_id for m in members]
        usernames = {u.id: u.username for u in db.query(User).filter(User.id.in_(user_ids)).all()}
        rows = []
        for m in members:
            current = _progress_for_member(db, challenge, m.user_id)
            rows.append({
                "user_id": m.user_id,
                "username": usernames.get(m.user_id, "?"),
                "joined_at": m.joined_at.isoformat(),
                "current": current,
                "completed": current >= challenge.target,
            })
        # Leaderboard ordering: completed first (most progress wins on ties),
        # then in-progress by progress desc, then by joined_at asc.
        rows.sort(key=lambda r: (
            0 if r["completed"] else 1,
            -r["current"],
            r["joined_at"],
        ))
        base["members"] = rows
    return base


@router.post("", status_code=201)
def create_challenge(
    payload: CreateChallengeBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    if payload.metric not in VALID_METRICS:
        raise HTTPException(status_code=400, detail="invalid_metric")
    _validate_window(payload.starts_at, payload.ends_at)
    row = UserChallenge(
        creator_id=user.id,
        title=payload.title,
        metric=payload.metric,
        target=payload.target,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        created_at=now_utc(),
    )
    db.add(row)
    db.flush()
    db.add(UserChallengeMember(challenge_id=row.id, user_id=user.id, joined_at=now_utc()))
    db.commit()
    db.refresh(row)
    return _serialize(db, row, with_members=True)


@router.get("")
def list_challenges(
    scope: str = "joined",
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """scope=joined → challenges the user is in.
       scope=open   → active challenges they could still join (not yet a
                      member, ends_at > now)."""
    now = datetime.now(timezone.utc)
    if scope == "joined":
        member_rows = (
            db.query(UserChallengeMember)
            .filter(UserChallengeMember.user_id == user.id)
            .all()
        )
        challenge_ids = [m.challenge_id for m in member_rows]
        if not challenge_ids:
            return {"items": []}
        rows = db.query(UserChallenge).filter(UserChallenge.id.in_(challenge_ids)).all()
    elif scope == "open":
        my_memberships = {
            m.challenge_id
            for m in db.query(UserChallengeMember).filter(UserChallengeMember.user_id == user.id).all()
        }
        # SQLite strips tz info on round-trip, so we filter in Python with
        # tz-aware comparison rather than relying on the DB to compare a
        # tz-naive column with a tz-aware param.
        all_rows = db.query(UserChallenge).all()
        rows = [
            r for r in all_rows
            if _ensure_aware(r.ends_at) > now and r.id not in my_memberships
        ]
    else:
        raise HTTPException(status_code=400, detail="invalid_scope")
    return {"items": [_serialize(db, r) for r in rows]}


@router.get("/{challenge_id}")
def get_challenge(
    challenge_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    row = db.get(UserChallenge, challenge_id)
    if row is None:
        raise HTTPException(status_code=404, detail="challenge_not_found")
    is_member = db.query(UserChallengeMember).filter(
        UserChallengeMember.challenge_id == challenge_id,
        UserChallengeMember.user_id == user.id,
    ).first() is not None
    return _serialize(db, row, with_members=is_member)


@router.post("/{challenge_id}/join", status_code=201)
def join_challenge(
    challenge_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    challenge = db.get(UserChallenge, challenge_id)
    if challenge is None:
        raise HTTPException(status_code=404, detail="challenge_not_found")
    if _ensure_aware(challenge.ends_at) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="challenge_ended")
    member = UserChallengeMember(challenge_id=challenge_id, user_id=user.id, joined_at=now_utc())
    db.add(member)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return {"already_joined": True}
    return {"joined": True}


@router.delete("/{challenge_id}/join", status_code=204)
def leave_challenge(
    challenge_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    deleted = (
        db.query(UserChallengeMember)
        .filter(
            UserChallengeMember.challenge_id == challenge_id,
            UserChallengeMember.user_id == user.id,
        )
        .delete(synchronize_session=False)
    )
    db.commit()
    if not deleted:
        raise HTTPException(status_code=404, detail="not_a_member")


@router.delete("/{challenge_id}", status_code=204)
def delete_challenge(
    challenge_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    row = db.get(UserChallenge, challenge_id)
    if row is None:
        raise HTTPException(status_code=404, detail="challenge_not_found")
    if row.creator_id != user.id:
        raise HTTPException(status_code=403, detail="creator_only")
    db.delete(row)
    db.commit()
