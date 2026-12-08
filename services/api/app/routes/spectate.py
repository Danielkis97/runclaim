from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import LivePosition, SpectatorRequest, User, now_utc
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.push import send_to_user
from app.services.rate_limit import limiter, user_or_ip_key

router = APIRouter(prefix="/spectate", tags=["spectate"])

POSITION_TTL = timedelta(seconds=60)
REQUEST_DECLINE_COOLDOWN = timedelta(hours=24)


# ----- Requests -------------------------------------------------------------


class CreateRequestBody(BaseModel):
    runner_username: str = Field(min_length=1, max_length=40)


@router.post("/request", status_code=201)
@limiter.limit("20/hour", key_func=user_or_ip_key)
def create_request(
    request: Request,
    payload: CreateRequestBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    runner = db.query(User).filter(User.username == payload.runner_username).first()
    if runner is None:
        raise HTTPException(status_code=404, detail="user_not_found")
    if runner.id == user.id:
        raise HTTPException(status_code=400, detail="cannot_spectate_self")
    from app.routes.moderation import blocked_pair_ids
    if runner.id in blocked_pair_ids(db, user.id):
        # Hide the existence of a block — looks like the user just doesn't exist.
        raise HTTPException(status_code=404, detail="user_not_found")
    existing = (
        db.query(SpectatorRequest)
        .filter(SpectatorRequest.requester_id == user.id, SpectatorRequest.runner_id == runner.id)
        .first()
    )
    if existing is not None:
        # Cooldown: after a decline, the same person can't re-pester for 24h.
        if existing.status == "declined" and existing.responded_at is not None:
            responded = existing.responded_at
            if responded.tzinfo is None:
                responded = responded.replace(tzinfo=timezone.utc)
            if datetime.now(timezone.utc) - responded < REQUEST_DECLINE_COOLDOWN:
                raise HTTPException(status_code=429, detail="request_cooldown")
        # Re-issue lets a previously declined / revoked relationship be
        # asked for again without violating the unique pair constraint.
        existing.status = "pending"
        existing.created_at = now_utc()
        existing.responded_at = None
        db.commit()
        request_row = existing
    else:
        request_row = SpectatorRequest(
            requester_id=user.id,
            runner_id=runner.id,
            status="pending",
        )
        db.add(request_row)
        try:
            db.commit()
            db.refresh(request_row)
        except IntegrityError:
            # Concurrent double-submit: another request inserted the (requester,
            # runner) row first. The unique constraint rejected this one — reuse
            # the winner's row instead of surfacing a 500 / leaving a duplicate.
            db.rollback()
            request_row = (
                db.query(SpectatorRequest)
                .filter(SpectatorRequest.requester_id == user.id, SpectatorRequest.runner_id == runner.id)
                .first()
            )
            if request_row is None:
                raise
    # Notify the runner so they can act on the request from the lock screen.
    try:
        send_to_user(
            db,
            user_id=runner.id,
            title="🔭 Spectator-Anfrage",
            body=f"{user.username or 'jemand'} möchte deine Runs live verfolgen.",
            category="default",
            data={"spectator_request_id": request_row.id, "requester_id": user.id},
        )
    except Exception:
        pass
    return {"id": request_row.id, "status": request_row.status}


@router.get("/requests")
def list_requests(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Two lists: people asking to watch ME, plus people I asked to watch."""
    incoming = (
        db.query(SpectatorRequest)
        .filter(SpectatorRequest.runner_id == user.id)
        .order_by(SpectatorRequest.created_at.desc())
        .all()
    )
    outgoing = (
        db.query(SpectatorRequest)
        .filter(SpectatorRequest.requester_id == user.id)
        .order_by(SpectatorRequest.created_at.desc())
        .all()
    )
    other_ids = list({r.requester_id for r in incoming} | {r.runner_id for r in outgoing})
    usernames = (
        {u.id: u.username for u in db.query(User).filter(User.id.in_(other_ids)).all()}
        if other_ids
        else {}
    )
    return {
        "incoming": [
            {
                "id": r.id,
                "requester_id": r.requester_id,
                "requester_username": usernames.get(r.requester_id, "?"),
                "status": r.status,
                "created_at": r.created_at.isoformat(),
            }
            for r in incoming
        ],
        "outgoing": [
            {
                "id": r.id,
                "runner_id": r.runner_id,
                "runner_username": usernames.get(r.runner_id, "?"),
                "status": r.status,
                "created_at": r.created_at.isoformat(),
            }
            for r in outgoing
        ],
    }


@router.post("/requests/{request_id}/accept")
def accept_request(
    request_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    row = db.query(SpectatorRequest).filter(SpectatorRequest.id == request_id).first()
    if row is None or row.runner_id != user.id:
        raise HTTPException(status_code=404, detail="request_not_found")
    if row.status == "accepted":
        return {"id": row.id, "status": row.status}
    row.status = "accepted"
    row.responded_at = now_utc()
    db.commit()
    return {"id": row.id, "status": row.status}


@router.post("/requests/{request_id}/decline")
def decline_request(
    request_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    row = db.query(SpectatorRequest).filter(SpectatorRequest.id == request_id).first()
    if row is None or row.runner_id != user.id:
        raise HTTPException(status_code=404, detail="request_not_found")
    row.status = "declined"
    row.responded_at = now_utc()
    db.commit()
    return {"id": row.id, "status": row.status}


@router.delete("/requests/{request_id}", status_code=204)
def revoke_request(
    request_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    """Either side can drop a request — the spectator stops watching or the
    runner kicks them out."""
    row = db.query(SpectatorRequest).filter(SpectatorRequest.id == request_id).first()
    if row is None or (row.requester_id != user.id and row.runner_id != user.id):
        raise HTTPException(status_code=404, detail="request_not_found")
    db.delete(row)
    db.commit()
    return Response(status_code=204)


# ----- Live position --------------------------------------------------------


class PublishPositionBody(BaseModel):
    activity_id: str = Field(min_length=1, max_length=80)
    lat: float
    lng: float
    accuracy_m: float | None = None
    speed_mps: float | None = None
    heading: float | None = None
    distance_m: float = Field(ge=0)
    duration_seconds: int = Field(ge=0)
    activity_type: str | None = Field(default=None, max_length=16)


@router.post("/position")
def publish_position(
    payload: PublishPositionBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Runner publishes their current GPS + metrics so accepted spectators
    can poll it. The runner doesn't need to do anything special if they have
    no accepted spectators — publishing is cheap and the row stays stale
    until the next run anyway."""
    if not user.allow_spectators:
        # Opted out: never persist live GPS. Clear any stale row and report
        # nothing published (same response key so the client shape is stable).
        db.query(LivePosition).filter(LivePosition.user_id == user.id).delete(synchronize_session=False)
        db.commit()
        return {"published_at": None}
    ts = now_utc()
    existing = db.query(LivePosition).filter(LivePosition.user_id == user.id).first()
    if existing is None:
        row = LivePosition(
            user_id=user.id,
            activity_id=payload.activity_id,
            lat=payload.lat,
            lng=payload.lng,
            accuracy_m=payload.accuracy_m,
            speed_mps=payload.speed_mps,
            heading=payload.heading,
            distance_m=payload.distance_m,
            duration_seconds=payload.duration_seconds,
            activity_type=payload.activity_type,
            published_at=ts,
        )
        db.add(row)
    else:
        existing.activity_id = payload.activity_id
        existing.lat = payload.lat
        existing.lng = payload.lng
        existing.accuracy_m = payload.accuracy_m
        existing.speed_mps = payload.speed_mps
        existing.heading = payload.heading
        existing.distance_m = payload.distance_m
        existing.duration_seconds = payload.duration_seconds
        existing.activity_type = payload.activity_type
        existing.published_at = ts
    db.commit()
    return {"published_at": ts.isoformat()}


@router.delete("/position", status_code=204)
def clear_position(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    """Called when the runner finishes their activity so spectators stop
    polling a stale point. Not strictly required — the TTL handles it — but
    nicer UX."""
    db.query(LivePosition).filter(LivePosition.user_id == user.id).delete(synchronize_session=False)
    db.commit()
    return Response(status_code=204)


@router.get("/{runner_id}/position")
def get_position(
    runner_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    # Permission check: requester must have an accepted request for this
    # runner, OR be the runner themselves, OR be co-members of an active
    # run_group together (the group-runs flow auto-grants visibility while
    # the group is active).
    if runner_id != user.id:
        # 1. A block severs all live-location access in either direction.
        from app.routes.moderation import blocked_pair_ids
        if runner_id in blocked_pair_ids(db, user.id):
            raise HTTPException(status_code=403, detail="not_accepted")
        # 2. Master switch: the runner must allow live spectating at all. This
        #    gates BOTH the spectator path and the group buddy-view.
        runner = db.get(User, runner_id)
        if runner is None or not runner.allow_spectators:
            return {"active": False}
        # 3. Consent path: an accepted request OR an active shared group.
        accepted = (
            db.query(SpectatorRequest)
            .filter(
                SpectatorRequest.requester_id == user.id,
                SpectatorRequest.runner_id == runner_id,
                SpectatorRequest.status == "accepted",
            )
            .first()
        )
        if accepted is None:
            from app.routes.groups import shared_active_group_ids
            if not shared_active_group_ids(db, user.id, runner_id):
                raise HTTPException(status_code=403, detail="not_accepted")
    row = db.query(LivePosition).filter(LivePosition.user_id == runner_id).first()
    if row is None:
        return {"active": False}
    published = row.published_at if row.published_at.tzinfo else row.published_at.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) - published > POSITION_TTL:
        return {"active": False}
    return {
        "active": True,
        "activity_id": row.activity_id,
        "activity_type": row.activity_type,
        "lat": row.lat,
        "lng": row.lng,
        "accuracy_m": row.accuracy_m,
        "speed_mps": row.speed_mps,
        "heading": row.heading,
        "distance_m": row.distance_m,
        "duration_seconds": row.duration_seconds,
        "published_at": published.isoformat(),
    }


@router.get("/watchers")
def list_watchers(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """List everyone who can currently watch me (i.e. accepted requests).
    Used by the LiveActivity banner so the runner knows who's tuning in."""
    rows = (
        db.query(SpectatorRequest)
        .filter(SpectatorRequest.runner_id == user.id, SpectatorRequest.status == "accepted")
        .all()
    )
    if not rows:
        return {"items": []}
    requester_ids = [r.requester_id for r in rows]
    usernames = {u.id: u.username for u in db.query(User).filter(User.id.in_(requester_ids)).all()}
    return {
        "items": [
            {
                "id": r.id,
                "requester_id": r.requester_id,
                "requester_username": usernames.get(r.requester_id, "?"),
            }
            for r in rows
        ]
    }
