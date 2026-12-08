from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, User, now_utc
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.region_battle import battle_entries, iso_week_window, COUNTED_CAPTURE_TYPES
from app.services.regions import region_name

router = APIRouter(prefix="/regions", tags=["regions"])


PERIOD_DAYS = {"week": 7, "month": 30, "all": None}


@router.get("/leaderboard")
def regional_leaderboard(
    period: str = Query("week", pattern="^(week|month|all)$"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Aggregate activities by region and rank by total km. Each entry also
    surfaces captures and cells_per_km so the UI can show the user's home-
    region competitive metric (more cells per km = more efficient runner)."""
    days = PERIOD_DAYS[period]
    cutoff = datetime.now(timezone.utc) - timedelta(days=days) if days else None

    distance_q = db.query(
        Activity.region_code,
        func.sum(Activity.distance_m).label("distance_m"),
        func.count(Activity.id).label("activities"),
        func.count(func.distinct(Activity.user_id)).label("runners"),
    ).filter(Activity.region_code.isnot(None))
    if cutoff is not None:
        distance_q = distance_q.filter(Activity.created_at >= cutoff)
    distance_q = distance_q.group_by(Activity.region_code)
    distance_rows = {row.region_code: row for row in distance_q.all()}

    capture_q = db.query(
        Activity.region_code,
        func.count(CaptureEventModel.id).label("captures"),
    ).join(CaptureEventModel, CaptureEventModel.activity_id == Activity.id).filter(
        Activity.region_code.isnot(None),
    )
    if cutoff is not None:
        capture_q = capture_q.filter(Activity.created_at >= cutoff)
    capture_q = capture_q.group_by(Activity.region_code)
    capture_rows = {row.region_code: row.captures for row in capture_q.all()}

    entries = []
    for code, row in distance_rows.items():
        distance_km = float(row.distance_m or 0) / 1000.0
        captures = int(capture_rows.get(code, 0))
        cells_per_km = captures / distance_km if distance_km > 0 else 0.0
        entries.append({
            "region_code": code,
            "name": region_name(code),
            "distance_km": round(distance_km, 2),
            "activities": int(row.activities),
            "runners": int(row.runners),
            "captures": captures,
            "cells_per_km": round(cells_per_km, 3),
        })

    # Default sort key — most efficient region (cells/km) first, tiebreak on
    # total captures. Frontend can resort if it wants raw km.
    entries.sort(key=lambda e: (e["cells_per_km"], e["captures"]), reverse=True)
    for rank, entry in enumerate(entries, start=1):
        entry["rank"] = rank

    me_region = _user_region(db, user)
    me = next((e for e in entries if e["region_code"] == me_region), None) if me_region else None

    return {
        "period": period,
        "entries": entries,
        "me_region": me_region,
        "me": me,
    }


def _user_region(db: Session, user: User) -> str | None:
    """Pick a region for the user: explicit profile setting wins, else their
    most-recent activity's region."""
    if user.region_code:
        return user.region_code
    row = (
        db.query(Activity.region_code)
        .filter(Activity.user_id == user.id, Activity.region_code.isnot(None))
        .order_by(Activity.created_at.desc())
        .first()
    )
    return row.region_code if row else None


@router.get("/battle")
def bundesland_battle(
    week: str = Query("current", pattern="^(current|last)$"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Weekly per-capita Bundesland battle. Each user's captures count for their
    HOME region (user.region_code). 'last' shifts the window to the prior week."""
    start, end = iso_week_window(now_utc(), week)
    entries = battle_entries(db, start, end)
    champion = next((e for e in entries if e["rank"] == 1), None)
    champ_lite = (
        {"region_code": champion["region_code"], "name": champion["name"], "score": champion["score"]}
        if champion else None
    )

    my_region_code = user.region_code
    my_region = next((e for e in entries if e["region_code"] == my_region_code), None) if my_region_code else None
    if my_region is not None:
        my_region = dict(my_region)
        my_region["gap_to_first"] = (
            round((champion["score"] - my_region["score"]), 3)
            if champion and my_region["qualified"] else None
        )

    my_contribution = None
    my_region_top: list[dict] = []
    if my_region_code:
        member_caps = _member_captures(db, my_region_code, start, end)  # [(user_id, captures)] desc
        names = _display_names(db, [uid for uid, _ in member_caps[:5]])
        my_region_top = [
            {
                "rank": i + 1,
                "user_id": uid,
                "display_name": names.get(uid, {}).get("display_name", uid[:8]),
                "is_anonymous": names.get(uid, {}).get("is_anonymous", False),
                "captures": int(caps),
            }
            for i, (uid, caps) in enumerate(member_caps[:5])
        ]
        my_caps = next((caps for uid, caps in member_caps if uid == user.id), 0)
        my_rank = next((i + 1 for i, (uid, _) in enumerate(member_caps) if uid == user.id), None)
        my_contribution = {
            "captures": int(my_caps),
            "rank_in_region": my_rank,
            "region_active_count": len(member_caps),
        }

    return {
        "week": week,
        "window_start": start.isoformat(),
        "window_end": end.isoformat(),
        "champion": champ_lite,
        "entries": entries,
        "my_region": my_region,
        "my_region_code": user.region_code,
        "my_contribution": my_contribution,
        "my_region_top": my_region_top,
    }


def _member_captures(db: Session, region_code: str, start, end) -> list[tuple[str, int]]:
    """Per-member capture counts in a region for the window, highest first."""
    rows = (
        db.query(CaptureEventModel.user_id, func.count(CaptureEventModel.id).label("captures"))
        .join(Activity, Activity.id == CaptureEventModel.activity_id)
        .join(User, User.id == CaptureEventModel.user_id)
        .filter(
            User.region_code == region_code,
            CaptureEventModel.capture_type.in_(COUNTED_CAPTURE_TYPES),
            Activity.created_at >= start,
            Activity.created_at < end,
        )
        .group_by(CaptureEventModel.user_id)
        .order_by(func.count(CaptureEventModel.id).desc(), CaptureEventModel.user_id.asc())
        .all()
    )
    return [(r.user_id, int(r.captures)) for r in rows]


def _display_names(db: Session, user_ids: list[str]) -> dict[str, dict]:
    if not user_ids:
        return {}
    out: dict[str, dict] = {}
    for u in db.query(User).filter(User.id.in_(user_ids)).all():
        anon = bool(u.anonymous_leaderboard)
        out[u.id] = {
            "display_name": f"runner-{u.id[:8]}" if anon else (u.username or u.id),
            "is_anonymous": anon,
        }
    return out
