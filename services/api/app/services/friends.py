"""Friendship state machine + lookups.

Symmetry note: a friendship is asymmetric at request time (one user sends,
the other receives) but symmetric after acceptance — both directions count
as "friend". `accepted_friend_ids` flattens that into a set so the
leaderboard query is a simple `user_id IN (...)`.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Iterable

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.models import Friendship, User

REQUEST_DECLINE_COOLDOWN = timedelta(hours=24)


def request_friend(db: Session, requester: User, target_username: str) -> Friendship:
    target_username = target_username.strip()
    if not target_username:
        raise HTTPException(status_code=400, detail="username_required")
    target = db.query(User).filter(User.username == target_username).first()
    if target is None:
        raise HTTPException(status_code=404, detail="user_not_found")
    if target.id == requester.id:
        raise HTTPException(status_code=400, detail="cannot_friend_self")
    # A block is bilateral and absolute (enforced on spectate / groups / kudos).
    # Without this guard a blocked user could re-initiate a friendship — and the
    # reciprocal-pending branch below would even auto-accept it. Hide the block
    # behind a 404, same as a non-existent user (matches the spectate flow).
    from app.routes.moderation import blocked_pair_ids
    if target.id in blocked_pair_ids(db, requester.id):
        raise HTTPException(status_code=404, detail="user_not_found")

    existing = (
        db.query(Friendship)
        .filter(
            or_(
                (Friendship.requester_id == requester.id) & (Friendship.addressee_id == target.id),
                (Friendship.requester_id == target.id) & (Friendship.addressee_id == requester.id),
            )
        )
        .first()
    )
    if existing is not None:
        # Reciprocal pending request → auto-accept (both sides asked).
        if existing.status == "pending" and existing.requester_id == target.id:
            existing.status = "accepted"
            existing.responded_at = datetime.now(timezone.utc)
            db.commit()
            return existing
        if existing.status == "accepted":
            raise HTTPException(status_code=409, detail="already_friends")
        if existing.status == "pending":
            raise HTTPException(status_code=409, detail="request_already_pending")
        if existing.status == "declined":
            # Cooldown: after a decline, no re-request for 24h (anti-harassment).
            if existing.responded_at is not None:
                responded = existing.responded_at
                if responded.tzinfo is None:
                    responded = responded.replace(tzinfo=timezone.utc)
                if datetime.now(timezone.utc) - responded < REQUEST_DECLINE_COOLDOWN:
                    raise HTTPException(status_code=429, detail="request_cooldown")
            # Re-request after decline: flip back to pending, reset timestamps.
            existing.status = "pending"
            existing.requester_id = requester.id
            existing.addressee_id = target.id
            existing.created_at = datetime.now(timezone.utc)
            existing.responded_at = None
            db.commit()
            return existing

    row = Friendship(
        requester_id=requester.id,
        addressee_id=target.id,
        status="pending",
        created_at=datetime.now(timezone.utc),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def respond_to_request(db: Session, user: User, request_id: int, accept: bool) -> Friendship:
    row = db.get(Friendship, request_id)
    if row is None or row.addressee_id != user.id:
        raise HTTPException(status_code=404, detail="request_not_found")
    if row.status != "pending":
        raise HTTPException(status_code=409, detail="request_already_resolved")
    row.status = "accepted" if accept else "declined"
    row.responded_at = datetime.now(timezone.utc)
    db.commit()
    return row


def unfriend(db: Session, user: User, other_user_id: str) -> int:
    rows = (
        db.query(Friendship)
        .filter(
            Friendship.status == "accepted",
            or_(
                (Friendship.requester_id == user.id) & (Friendship.addressee_id == other_user_id),
                (Friendship.requester_id == other_user_id) & (Friendship.addressee_id == user.id),
            ),
        )
        .all()
    )
    for row in rows:
        db.delete(row)
    db.commit()
    return len(rows)


def accepted_friend_ids(db: Session, user_id: str) -> set[str]:
    rows = (
        db.query(Friendship)
        .filter(
            Friendship.status == "accepted",
            or_(Friendship.requester_id == user_id, Friendship.addressee_id == user_id),
        )
        .all()
    )
    return {row.requester_id if row.addressee_id == user_id else row.addressee_id for row in rows}


def list_friends(db: Session, user: User) -> dict:
    accepted = (
        db.query(Friendship)
        .filter(
            Friendship.status == "accepted",
            or_(Friendship.requester_id == user.id, Friendship.addressee_id == user.id),
        )
        .all()
    )
    incoming = (
        db.query(Friendship)
        .filter(Friendship.status == "pending", Friendship.addressee_id == user.id)
        .all()
    )
    outgoing = (
        db.query(Friendship)
        .filter(Friendship.status == "pending", Friendship.requester_id == user.id)
        .all()
    )
    user_lookup = _bulk_user_lookup(db, _collect_user_ids([accepted, incoming, outgoing], me=user.id))

    return {
        "friends": [
            {
                "id": row.id,
                "user_id": _other(row, user.id),
                "username": user_lookup.get(_other(row, user.id), "?"),
                "accepted_at": row.responded_at.isoformat() if row.responded_at else None,
            }
            for row in accepted
        ],
        "incoming_requests": [
            {
                "id": row.id,
                "requester_id": row.requester_id,
                "requester_username": user_lookup.get(row.requester_id, "?"),
                "created_at": row.created_at.isoformat(),
            }
            for row in incoming
        ],
        "outgoing_requests": [
            {
                "id": row.id,
                "addressee_id": row.addressee_id,
                "addressee_username": user_lookup.get(row.addressee_id, "?"),
                "created_at": row.created_at.isoformat(),
            }
            for row in outgoing
        ],
    }


def _collect_user_ids(row_lists: Iterable[Iterable[Friendship]], *, me: str) -> set[str]:
    ids: set[str] = set()
    for lst in row_lists:
        for row in lst:
            ids.add(row.requester_id)
            ids.add(row.addressee_id)
    ids.discard(me)
    return ids


def _bulk_user_lookup(db: Session, user_ids: set[str]) -> dict[str, str]:
    if not user_ids:
        return {}
    rows = db.query(User.id, User.username, User.anonymous_leaderboard).filter(User.id.in_(user_ids)).all()
    return {
        r.id: (f"runner-{r.id[:8]}" if r.anonymous_leaderboard else (r.username or r.id))
        for r in rows
    }


def _other(row: Friendship, me: str) -> str:
    return row.requester_id if row.addressee_id == me else row.addressee_id
