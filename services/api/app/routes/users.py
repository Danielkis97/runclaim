from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, Kudo, RegionAward, SeasonAward, User, ZoneCellModel
from app.db.session import get_db
from app.services.achievements import CATALOG, unlocked_keys
from app.services.auth import get_current_user
from app.services.friends import accepted_friend_ids
from app.services.region_settlement import list_region_awards_for_user
from app.services.user_stats import user_stats

router = APIRouter(prefix="/users", tags=["users"])


def _profile_prestige(db: Session, target_id: str) -> dict:
    """Compact public prestige cabinet: unlocked prestige badges, season-award
    count (individual awards, not months), and Bundesland titles (count + recent 3)."""
    unlocked = unlocked_keys(db, target_id)
    achievements = [
        {"key": a.key, "title": a.title, "tier": a.tier}
        for a in CATALOG
        if a.category == "prestige" and a.key in unlocked
    ]
    season_award_count = (
        db.query(func.count(SeasonAward.id)).filter(SeasonAward.user_id == target_id).scalar() or 0
    )
    region_count = (
        db.query(func.count(RegionAward.id)).filter(RegionAward.user_id == target_id).scalar() or 0
    )
    recent = list_region_awards_for_user(db, target_id, limit=3)
    return {
        "achievements": achievements,
        "season_award_count": int(season_award_count),
        "region_titles": {
            "count": int(region_count),
            "recent": [{"period_label": r["period_label"], "region_name": r["region_name"]} for r in recent],
        },
    }


@router.get("/me/stats")
def get_me_stats(db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    result = user_stats(db, user.id)
    db.commit()
    return result


@router.get("/{target_user_id}/profile")
def get_user_profile(target_user_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    """Public-ish profile view. Visible if the target is the requester, a
    friend, or has public_profile=true. Otherwise 404 so we don't leak
    existence."""
    target = db.get(User, target_user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="user_not_found")
    is_self = target.id == user.id
    is_friend = target.id in accepted_friend_ids(db, user.id) if not is_self else False
    if not is_self and not is_friend and not target.public_profile:
        raise HTTPException(status_code=404, detail="user_not_found")

    display_name = (
        f"runner-{target.id[:8]}" if target.anonymous_leaderboard and not is_self else target.username or "?"
    )

    # Lifetime stats are opt-in for strangers. Self + accepted friends always
    # see them; everyone else only when the owner set show_public_stats. We
    # skip the aggregate queries entirely when the block won't be returned.
    stats_visible = is_self or is_friend or bool(target.show_public_stats)
    lifetime: dict | None = None
    if stats_visible:
        lifetime_distance = db.query(func.coalesce(func.sum(Activity.distance_m), 0)).filter(
            Activity.user_id == target.id, Activity.analysis_status != "error"
        ).scalar() or 0
        lifetime_runs = db.query(func.count(Activity.id)).filter(
            Activity.user_id == target.id, Activity.analysis_status != "error"
        ).scalar() or 0
        lifetime_captures = db.query(func.count(CaptureEventModel.id)).filter(
            CaptureEventModel.user_id == target.id
        ).scalar() or 0
        cells_held = db.query(func.count(ZoneCellModel.h3_cell_id)).filter(
            ZoneCellModel.owner_user_id == target.id
        ).scalar() or 0
        lifetime = {
            "distance_m": float(lifetime_distance),
            "run_count": int(lifetime_runs),
            "captures": int(lifetime_captures),
            "cells_held": int(cells_held),
        }

    # Recent activities only shown to friends and self.
    recent = []
    if is_self or is_friend:
        rows = (
            db.query(Activity)
            .filter(Activity.user_id == target.id, Activity.analysis_status != "error")
            .order_by(Activity.started_at.desc())
            .limit(10)
            .all()
        )
        recent_ids = [r.id for r in rows]
        kudo_counts = dict(
            db.query(Kudo.activity_id, func.count(Kudo.id))
            .filter(Kudo.activity_id.in_(recent_ids))
            .group_by(Kudo.activity_id)
            .all()
        ) if recent_ids else {}
        my_kudo_reactions = dict(
            db.query(Kudo.activity_id, Kudo.reaction)
            .filter(Kudo.activity_id.in_(recent_ids), Kudo.user_id == user.id)
            .all()
        ) if recent_ids else {}

        prefix = f"{target.id}:"
        for row in rows:
            recent.append({
                "id": row.id[len(prefix):] if row.id.startswith(prefix) else row.id,
                "type": row.type,
                "started_at": row.started_at.isoformat() if row.started_at else None,
                "distance_m": row.distance_m,
                "duration_seconds": row.duration_seconds,
                "analysis_status": row.analysis_status,
                "kudo_count": int(kudo_counts.get(row.id, 0)),
                "i_gave_kudos": row.id in my_kudo_reactions,
                "my_reaction": my_kudo_reactions.get(row.id),
            })

    return {
        "id": target.id,
        "username": display_name,
        "avatar_url": target.avatar_url if (is_self or is_friend or target.public_profile) else None,
        "bio": target.bio if (is_self or is_friend or target.public_profile) else None,
        "pinned_activity_id": target.pinned_activity_id if (is_self or is_friend or target.public_profile) else None,
        "is_self": is_self,
        "is_friend": is_friend,
        "anonymous": bool(target.anonymous_leaderboard),
        "stats_public": bool(target.show_public_stats),
        "lifetime": lifetime,
        "recent_activities": recent,
        "prestige": _profile_prestige(db, target.id),
    }
