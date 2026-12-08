from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, GroupCaptureCredit, RunGroup, RunGroupMember, User, now_utc
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.push import send_to_user
from app.services.region_battle import COUNTED_CAPTURE_TYPES

router = APIRouter(prefix="/groups", tags=["groups"])


# ----- Helpers --------------------------------------------------------------


def _member_ids(db: Session, group_id: int) -> set[str]:
    rows = (
        db.query(RunGroupMember.user_id)
        .filter(RunGroupMember.group_id == group_id, RunGroupMember.left_at.is_(None))
        .all()
    )
    return {r.user_id for r in rows}


def _is_member(db: Session, group_id: int, user_id: str) -> bool:
    row = (
        db.query(RunGroupMember)
        .filter(
            RunGroupMember.group_id == group_id,
            RunGroupMember.user_id == user_id,
            RunGroupMember.left_at.is_(None),
        )
        .first()
    )
    return row is not None


def _serialise_group(db: Session, group: RunGroup, viewer_id: str | None = None) -> dict:
    member_ids = list(_member_ids(db, group.id))
    if viewer_id is not None:
        from app.routes.moderation import blocked_pair_ids
        blocked = blocked_pair_ids(db, viewer_id)
        member_ids = [m for m in member_ids if m == viewer_id or m not in blocked]
    usernames = (
        {u.id: u.username for u in db.query(User).filter(User.id.in_(member_ids)).all()}
        if member_ids
        else {}
    )
    return {
        "id": group.id,
        "name": group.name,
        "creator_id": group.creator_id,
        "status": group.status,
        "invite_code": group.invite_code,
        "started_at": group.started_at.isoformat() if group.started_at else None,
        "ended_at": group.ended_at.isoformat() if group.ended_at else None,
        "created_at": group.created_at.isoformat(),
        "members": [
            {"user_id": uid, "username": usernames.get(uid, "?")}
            for uid in member_ids
        ],
    }


def _group_recap(db: Session, group: RunGroup, viewer_id: str) -> dict:
    """On-read summary of a group run over [started_at, ended_at or now].
    Contribution = the member's non-error Activities started in the window
    (same approximation as the crew_runner achievement); co-captures are exact
    via GroupCaptureCredit.group_id. Everything is computed on the block-filtered
    member list."""
    start = group.started_at
    end = group.ended_at or now_utc()
    # SQLite returns timezone-naive datetimes; normalise both sides before subtraction.
    from datetime import timezone as _tz

    def _as_utc(dt):
        if dt.tzinfo is None:
            return dt.replace(tzinfo=_tz.utc)
        return dt

    duration_seconds = max(0, int((_as_utc(end) - _as_utc(start)).total_seconds()))

    # Include historical members: anyone who was present at some point during the
    # run window (left_at IS NULL means still a member; left_at >= start means
    # they were active at some point during the event). Joining a finished group
    # is already rejected by /join, so there is no need to filter on joined_at.
    hist_rows = (
        db.query(RunGroupMember.user_id)
        .filter(
            RunGroupMember.group_id == group.id,
            or_(RunGroupMember.left_at.is_(None), RunGroupMember.left_at >= start),
        )
        .all()
    )
    member_ids = [r.user_id for r in hist_rows]
    from app.routes.moderation import blocked_pair_ids
    blocked = blocked_pair_ids(db, viewer_id)
    member_ids = [m for m in member_ids if m == viewer_id or m not in blocked]
    usernames = (
        {u.id: u.username for u in db.query(User).filter(User.id.in_(member_ids)).all()} if member_ids else {}
    )

    participants = []
    for uid in member_ids:
        dist_row = (
            db.query(func.coalesce(func.sum(Activity.distance_m), 0.0), func.count(Activity.id))
            .filter(Activity.user_id == uid, Activity.analysis_status != "error",
                    Activity.started_at >= start, Activity.started_at < end)
            .one()
        )
        captures = (
            db.query(func.count(CaptureEventModel.id))
            .join(Activity, Activity.id == CaptureEventModel.activity_id)
            .filter(CaptureEventModel.user_id == uid, CaptureEventModel.capture_type.in_(COUNTED_CAPTURE_TYPES),
                    Activity.started_at >= start, Activity.started_at < end)
            .scalar()
        ) or 0
        co_captures = (
            db.query(func.count(GroupCaptureCredit.id))
            .filter(GroupCaptureCredit.group_id == group.id, GroupCaptureCredit.co_user_id == uid)
            .scalar()
        ) or 0
        participants.append({
            "user_id": uid, "username": usernames.get(uid, "?"),
            "distance_m": float(dist_row[0] or 0.0), "captures": int(captures), "co_captures": int(co_captures),
        })

    totals = {
        "distance_m": sum(p["distance_m"] for p in participants),
        "captures": sum(p["captures"] for p in participants),
        "co_captures": sum(p["co_captures"] for p in participants),
        "member_count": len(participants),
    }
    mvp = None
    if any(p["captures"] > 0 for p in participants):
        mvp = sorted(participants, key=lambda p: (-p["captures"], -p["distance_m"], p["user_id"]))[0]["user_id"]

    return {
        "group": {
            "id": group.id, "name": group.name, "status": group.status,
            "started_at": start.isoformat() if start else None,
            "ended_at": group.ended_at.isoformat() if group.ended_at else None,
            "duration_seconds": duration_seconds,
        },
        "participants": participants,
        "totals": totals,
        "mvp": mvp,
    }


def shared_active_group_ids(db: Session, user_a: str, user_b: str) -> list[int]:
    """Returns the IDs of run_groups where both users are currently active
    members AND the group itself is active. Used by the spectate endpoint
    to relax its permission check so group members can see each other live."""
    if user_a == user_b:
        return []
    # A block severs the group-coview shortcut even for a pre-existing shared
    # group, belt-and-suspenders with the block guard in get_position.
    from app.routes.moderation import blocked_pair_ids
    if user_b in blocked_pair_ids(db, user_a):
        return []
    rows = (
        db.query(RunGroup.id)
        .join(RunGroupMember, RunGroupMember.group_id == RunGroup.id)
        .filter(
            RunGroup.status == "active",
            RunGroupMember.user_id.in_([user_a, user_b]),
            RunGroupMember.left_at.is_(None),
        )
        .group_by(RunGroup.id)
        .having(func_count_distinct_user())
        .all()
    )
    return [row.id for row in rows]


def func_count_distinct_user():
    # Helper to keep the SQL builder readable. Counts distinct user_ids per
    # group and requires it to be 2 (i.e. both passed users are members).
    from sqlalchemy import func
    return func.count(func.distinct(RunGroupMember.user_id)) == 2


# ----- Requests -------------------------------------------------------------


class CreateGroupBody(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class JoinGroupBody(BaseModel):
    invite_code: str = Field(min_length=1, max_length=12)


@router.post("", status_code=201)
def create_group(
    payload: CreateGroupBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    # Short alphanumeric code — collision odds are negligible at MVP scale
    # but we still loop until unique to be safe.
    for _ in range(8):
        code = secrets.token_urlsafe(6)[:8].replace("-", "A").replace("_", "B").upper()
        if not db.query(RunGroup).filter(RunGroup.invite_code == code).first():
            break
    else:
        raise HTTPException(status_code=500, detail="invite_code_collision")
    group = RunGroup(
        name=payload.name.strip(),
        creator_id=user.id,
        status="lobby",
        invite_code=code,
    )
    db.add(group)
    db.commit()
    db.refresh(group)
    db.add(RunGroupMember(group_id=group.id, user_id=user.id, joined_at=now_utc()))
    db.commit()
    return _serialise_group(db, group, viewer_id=user.id)


@router.post("/join", status_code=200)
def join_group(
    payload: JoinGroupBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    group = db.query(RunGroup).filter(RunGroup.invite_code == payload.invite_code).first()
    if group is None:
        raise HTTPException(status_code=404, detail="group_not_found")
    if group.status == "finished":
        raise HTTPException(status_code=409, detail="group_finished")
    from app.routes.moderation import blocked_pair_ids
    blocked = blocked_pair_ids(db, user.id)
    if blocked and (_member_ids(db, group.id) & blocked):
        # Don't let a blocked user into a group with someone who blocked them
        # (or whom they blocked) — group co-membership grants live GPS view.
        raise HTTPException(status_code=403, detail="blocked")
    existing = (
        db.query(RunGroupMember)
        .filter(RunGroupMember.group_id == group.id, RunGroupMember.user_id == user.id)
        .first()
    )
    if existing is None:
        db.add(RunGroupMember(group_id=group.id, user_id=user.id, joined_at=now_utc()))
    elif existing.left_at is not None:
        # Rejoin after a previous leave.
        existing.left_at = None
        existing.joined_at = now_utc()
    db.commit()
    # Notify the creator that someone joined (skip if it's the creator's own
    # second device or whatever).
    if user.id != group.creator_id:
        try:
            send_to_user(
                db,
                user_id=group.creator_id,
                title="👥 Gruppe",
                body=f"{user.username or 'jemand'} ist dem Run beigetreten: {group.name}",
                category="default",
                data={"group_id": group.id, "joined_user_id": user.id},
            )
        except Exception:
            pass
    return _serialise_group(db, group, viewer_id=user.id)


@router.post("/{group_id}/start")
def start_group(
    group_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    group = db.query(RunGroup).filter(RunGroup.id == group_id).first()
    if group is None or not _is_member(db, group_id, user.id):
        raise HTTPException(status_code=404, detail="group_not_found")
    if group.creator_id != user.id:
        raise HTTPException(status_code=403, detail="not_group_creator")
    if group.status == "finished":
        raise HTTPException(status_code=409, detail="group_finished")
    if group.status == "active":
        return _serialise_group(db, group, viewer_id=user.id)
    group.status = "active"
    group.started_at = now_utc()
    db.commit()
    return _serialise_group(db, group, viewer_id=user.id)


@router.post("/{group_id}/finish")
def finish_group(
    group_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    group = db.query(RunGroup).filter(RunGroup.id == group_id).first()
    if group is None or not _is_member(db, group_id, user.id):
        raise HTTPException(status_code=404, detail="group_not_found")
    if group.creator_id != user.id:
        raise HTTPException(status_code=403, detail="not_group_creator")
    if group.status == "finished":
        return _serialise_group(db, group, viewer_id=user.id)
    group.status = "finished"
    group.ended_at = now_utc()
    db.commit()
    return _serialise_group(db, group, viewer_id=user.id)


@router.post("/{group_id}/leave", status_code=204)
def leave_group(
    group_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    row = (
        db.query(RunGroupMember)
        .filter(
            RunGroupMember.group_id == group_id,
            RunGroupMember.user_id == user.id,
            RunGroupMember.left_at.is_(None),
        )
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="not_member")
    row.left_at = now_utc()
    db.flush()  # so the next _member_ids query sees the left_at update
    # Auto-finish the group when the last active member leaves, otherwise
    # an orphaned group lingers forever.
    remaining = _member_ids(db, group_id)
    if not remaining:
        group = db.get(RunGroup, group_id)
        if group is not None and group.status != "finished":
            group.status = "finished"
            group.ended_at = now_utc()
    db.commit()
    return Response(status_code=204)


@router.get("/{group_id}")
def get_group(
    group_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    group = db.query(RunGroup).filter(RunGroup.id == group_id).first()
    if group is None or not _is_member(db, group_id, user.id):
        raise HTTPException(status_code=404, detail="group_not_found")
    return _serialise_group(db, group, viewer_id=user.id)


@router.get("/{group_id}/recap")
def group_recap(
    group_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    group = db.query(RunGroup).filter(RunGroup.id == group_id).first()
    if group is None or not _is_member(db, group_id, user.id):
        raise HTTPException(status_code=404, detail="group_not_found")
    if group.started_at is None:
        raise HTTPException(status_code=400, detail="not_started")
    return _group_recap(db, group, viewer_id=user.id)


@router.get("")
def my_groups(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """All groups I'm currently a member of, lobby + active. Finished groups
    drop off after they end — call this with a `limit` later if we ever want
    a history view."""
    rows = (
        db.query(RunGroup)
        .join(RunGroupMember, RunGroupMember.group_id == RunGroup.id)
        .filter(
            RunGroupMember.user_id == user.id,
            RunGroupMember.left_at.is_(None),
            RunGroup.status.in_(["lobby", "active"]),
        )
        .order_by(RunGroup.created_at.desc())
        .all()
    )
    return {"items": [_serialise_group(db, g, viewer_id=user.id) for g in rows]}
