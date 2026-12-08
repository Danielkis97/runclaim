from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field as PydField
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import Activity, Kudo, User
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.friends import accepted_friend_ids
from app.services.push import send_to_user

router = APIRouter(prefix="/activities", tags=["kudos"])


def _resolve_activity(db: Session, activity_id: str, requesting_user_id: str) -> Activity:
    """Find an activity by either the raw client id, the requester's prefixed
    form, or any friend-owned prefixed form. Only accessible if it belongs to
    the requester OR a friend — we don't expose strangers' activities.

    Blocks are bilateral: if either party has blocked the other, the activity
    becomes invisible (404) regardless of friendship status."""
    from app.routes.moderation import blocked_pair_ids

    friends = accepted_friend_ids(db, requesting_user_id)
    candidates = {activity_id, f"{requesting_user_id}:{activity_id}"} | {
        f"{fid}:{activity_id}" for fid in friends
    }
    row = db.query(Activity).filter(Activity.id.in_(list(candidates))).first()
    if row is None:
        raise HTTPException(status_code=404, detail="activity_not_found")
    if row.user_id != requesting_user_id and row.user_id not in friends:
        raise HTTPException(status_code=404, detail="activity_not_found")
    if row.user_id != requesting_user_id and row.user_id in blocked_pair_ids(db, requesting_user_id):
        raise HTTPException(status_code=404, detail="activity_not_found")
    return row


REACTIONS = {"clap", "strong", "fire", "wow", "fast"}
REACTION_EMOJI = {
    "clap": "👏",
    "strong": "💪",
    "fire": "🔥",
    "wow": "🤯",
    "fast": "⚡",
}


class KudoBody(BaseModel):
    reaction: str = PydField(default="clap", min_length=1, max_length=8)


@router.post("/{activity_id}/kudos", status_code=201)
def give_kudos(
    activity_id: str,
    payload: KudoBody | None = None,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> dict:
    reaction = (payload.reaction if payload else "clap")
    if reaction not in REACTIONS:
        raise HTTPException(status_code=400, detail="invalid_reaction")
    activity = _resolve_activity(db, activity_id, user.id)
    if activity.user_id == user.id:
        raise HTTPException(status_code=400, detail="cannot_kudo_own_activity")
    existing = db.query(Kudo).filter(Kudo.activity_id == activity.id, Kudo.user_id == user.id).first()
    if existing:
        # Allow changing the reaction without inserting a new row. Skip the
        # push if the user is just clicking the same emoji again.
        if existing.reaction == reaction:
            return {"id": existing.id, "already_given": True, "reaction": existing.reaction}
        existing.reaction = reaction
        existing.created_at = datetime.now(timezone.utc)
        db.commit()
        return {"id": existing.id, "already_given": False, "reaction": existing.reaction, "updated": True}
    row = Kudo(
        activity_id=activity.id,
        user_id=user.id,
        reaction=reaction,
        created_at=datetime.now(timezone.utc),
    )
    db.add(row)
    try:
        db.commit()
        db.refresh(row)
    except IntegrityError:
        # Concurrent double-tap: another request inserted the (activity, user)
        # kudo first (uq_kudo_activity_user). Reuse the winner's row and treat
        # this as idempotent instead of surfacing a 500.
        db.rollback()
        existing = db.query(Kudo).filter(Kudo.activity_id == activity.id, Kudo.user_id == user.id).first()
        if existing is None:
            raise
        return {"id": existing.id, "already_given": True, "reaction": existing.reaction}
    # Best-effort push to the activity owner.
    try:
        emoji = REACTION_EMOJI.get(reaction, "👏")
        send_to_user(
            db,
            user_id=activity.user_id,
            title=f"{emoji} Reaction von {user.username or 'einem Freund'}",
            body="Lass den Streak nicht abreißen.",
            category="kudos",
            data={"activity_id": activity_id, "from_user_id": user.id, "reaction": reaction},
        )
    except Exception:
        pass
    return {"id": row.id, "already_given": False, "reaction": row.reaction}


@router.delete("/{activity_id}/kudos", status_code=204)
def remove_kudos(activity_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> Response:
    activity = _resolve_activity(db, activity_id, user.id)
    db.query(Kudo).filter(Kudo.activity_id == activity.id, Kudo.user_id == user.id).delete(synchronize_session=False)
    db.commit()
    return Response(status_code=204)


# FROZEN (Phase 2 social-minimization): no client consumes this endpoint.
# The friends activity feed was removed from the app to avoid the
# content-feed creep vector. Do NOT re-enable / re-surface without an
# explicit spec decision. Kudos now live on the friend profile instead.
@router.get("/feed/friends")
def friends_activity_feed(limit: int = 30, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    """Friend activities sorted desc by started_at. Each row carries the
    kudo count + whether the requester already gave kudos."""
    from app.routes.moderation import blocked_pair_ids

    friend_ids = accepted_friend_ids(db, user.id) - blocked_pair_ids(db, user.id)
    if not friend_ids:
        return {"items": []}
    activities = (
        db.query(Activity)
        .filter(Activity.user_id.in_(friend_ids), Activity.analysis_status != "error")
        .order_by(Activity.started_at.desc())
        .limit(limit)
        .all()
    )
    if not activities:
        return {"items": []}
    activity_ids = [a.id for a in activities]
    # Bulk lookup kudo counts + per-reaction breakdown + my reaction.
    kudo_counts = dict(
        db.query(Kudo.activity_id, func.count(Kudo.id))
        .filter(Kudo.activity_id.in_(activity_ids))
        .group_by(Kudo.activity_id)
        .all()
    )
    reaction_rows = (
        db.query(Kudo.activity_id, Kudo.reaction, func.count(Kudo.id))
        .filter(Kudo.activity_id.in_(activity_ids))
        .group_by(Kudo.activity_id, Kudo.reaction)
        .all()
    )
    reaction_breakdown: dict[str, dict[str, int]] = {}
    for aid, reaction, count in reaction_rows:
        reaction_breakdown.setdefault(aid, {})[reaction] = int(count)
    my_kudos = set(
        row[0]
        for row in db.query(Kudo.activity_id)
        .filter(Kudo.activity_id.in_(activity_ids), Kudo.user_id == user.id)
        .all()
    )
    my_reactions = dict(
        db.query(Kudo.activity_id, Kudo.reaction)
        .filter(Kudo.activity_id.in_(activity_ids), Kudo.user_id == user.id)
        .all()
    )
    import json
    friend_rows = db.query(User).filter(User.id.in_(friend_ids)).all()
    usernames = {
        u.id: u.username if not u.anonymous_leaderboard else f"runner-{u.id[:8]}"
        for u in friend_rows
    }
    public_route_flag: dict[str, bool] = {}
    for u in friend_rows:
        flag = False
        if u.privacy_defaults:
            try:
                flag = bool(json.loads(u.privacy_defaults).get("publicRoute"))
            except (ValueError, TypeError):
                flag = False
        public_route_flag[u.id] = flag
    return {
        "items": [
            {
                "id": _strip_prefix(a.id, a.user_id),
                "owner_id": a.user_id,
                "owner_username": usernames.get(a.user_id, "?"),
                "owner_public_route": public_route_flag.get(a.user_id, False),
                "type": a.type,
                "started_at": a.started_at.isoformat() if a.started_at else None,
                "distance_m": a.distance_m,
                "duration_seconds": a.duration_seconds,
                "analysis_status": a.analysis_status,
                "kudo_count": int(kudo_counts.get(a.id, 0)),
                "i_gave_kudos": a.id in my_kudos,
                "reactions": reaction_breakdown.get(a.id, {}),
                "my_reaction": my_reactions.get(a.id),
            }
            for a in activities
        ]
    }


def _strip_prefix(activity_id: str, user_id: str) -> str:
    prefix = f"{user_id}:"
    return activity_id[len(prefix):] if activity_id.startswith(prefix) else activity_id

