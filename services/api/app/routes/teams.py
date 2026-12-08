from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, User
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.challenges import METRICS, ensure_current_challenges, progress_for_challenge
from app.services.region_battle import COUNTED_CAPTURE_TYPES
from app.services.teams import TEAM_COLORS

router = APIRouter(prefix="/teams", tags=["teams"])

PERIOD_DAYS = {"week": 7, "month": 30, "all": None}


@router.get("/leaderboard")
def team_leaderboard(
    period: str = Query("week", pattern="^(week|month|all)$"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Aggregate activities by user.team_color. Each entry surfaces total km,
    members (= distinct runners on that team), and the cells/km efficiency
    metric so the ranking rewards strategy, not just total km."""
    days = PERIOD_DAYS[period]
    cutoff = datetime.now(timezone.utc) - timedelta(days=days) if days else None

    distance_q = (
        db.query(
            User.team_color,
            func.sum(Activity.distance_m).label("distance_m"),
            func.count(Activity.id).label("activities"),
            func.count(func.distinct(Activity.user_id)).label("members"),
        )
        .join(Activity, Activity.user_id == User.id)
        .filter(User.team_color.isnot(None))
    )
    if cutoff is not None:
        distance_q = distance_q.filter(Activity.created_at >= cutoff)
    distance_q = distance_q.group_by(User.team_color)
    distance_rows = {row.team_color: row for row in distance_q.all()}

    capture_q = (
        db.query(
            User.team_color,
            func.count(CaptureEventModel.id).label("captures"),
        )
        .join(CaptureEventModel, CaptureEventModel.user_id == User.id)
        # Real captures only — blocked_* / private / refresh events would inflate
        # the cells/km efficiency metric (a team that keeps running into protected
        # enemy turf and getting blocked must not out-rank one that actually took
        # cells). Mirrors leaderboard / region-battle.
        .filter(User.team_color.isnot(None), CaptureEventModel.capture_type.in_(COUNTED_CAPTURE_TYPES))
    )
    if cutoff is not None:
        capture_q = capture_q.filter(CaptureEventModel.created_at >= cutoff)
    capture_q = capture_q.group_by(User.team_color)
    capture_rows = {row.team_color: row.captures for row in capture_q.all()}

    entries = []
    # Always include all four colours so the UI can render an empty bar for
    # a team that didn't run this period (otherwise the table just shrinks).
    for color in sorted(TEAM_COLORS):
        row = distance_rows.get(color)
        distance_km = float((row.distance_m if row else 0) or 0) / 1000.0
        activities = int(row.activities) if row else 0
        members = int(row.members) if row else 0
        captures = int(capture_rows.get(color, 0))
        cells_per_km = captures / distance_km if distance_km > 0 else 0.0
        entries.append({
            "team_color": color,
            "distance_km": round(distance_km, 2),
            "activities": activities,
            "members": members,
            "captures": captures,
            "cells_per_km": round(cells_per_km, 3),
        })

    entries.sort(key=lambda e: (e["cells_per_km"], e["captures"]), reverse=True)
    for rank, entry in enumerate(entries, start=1):
        entry["rank"] = rank

    me_color = user.team_color
    me = next((e for e in entries if e["team_color"] == me_color), None) if me_color else None

    return {
        "period": period,
        "entries": entries,
        "me_color": me_color,
        "me": me,
    }


@router.get("/challenges")
def team_challenges(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Returns this week's challenges per team with live progress. The first
    request of a fresh week auto-creates the eight (4 colours × 2 metrics)
    rows so we don't need a scheduled job."""
    metric_labels = {spec.key: spec.label for spec in METRICS}
    challenges = ensure_current_challenges(db)
    entries = []
    period_start = None
    period_end = None
    for row in challenges:
        period_start = period_start or row.period_start
        period_end = period_end or row.period_end
        progress = progress_for_challenge(db, row)
        target = row.target
        completed = progress >= target
        entries.append({
            "id": row.id,
            "team_color": row.team_color,
            "metric": row.metric,
            "metric_label": metric_labels.get(row.metric, row.metric),
            "target": target,
            "progress": progress,
            "completed": completed,
            "percent": min(100, round(progress / target * 100)) if target > 0 else 0,
        })
    entries.sort(key=lambda e: (e["team_color"], e["metric"]))
    return {
        "period_start": period_start.isoformat() if period_start else None,
        "period_end": period_end.isoformat() if period_end else None,
        "me_color": user.team_color,
        "entries": entries,
    }
