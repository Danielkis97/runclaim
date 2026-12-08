from __future__ import annotations

from dataclasses import asdict
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.auth import get_current_user
from sqlalchemy import func

from app.services.achievements import list_for_user
from app.services.fitness import (
    estimate_calories,
    is_new_personal_record,
    lifetime_stats,
    personal_records,
    streak,
    weekly_progress,
)
from app.db.models import Activity, CaptureEventModel

router = APIRouter(prefix="/fitness", tags=["fitness"])


@router.get("/me")
def get_fitness_overview(db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    """Single endpoint that powers the Home + Profile fitness widgets:
    streak, weekly goal progress, lifetime stats and personal records.
    Folded into one round-trip so the home screen stays snappy."""
    records = personal_records(db, user.id)
    lifetime = lifetime_stats(db, user.id)
    # persist_grace=True so the freebie gets recorded the moment the user
    # checks their streak post-gap. Idempotent — second call same day is a
    # no-op because the column is already set.
    current_streak = streak(db, user.id, persist_grace=True)
    progress = weekly_progress(db, user)
    return {
        "streak": {
            "current_days": current_streak.current_days,
            "longest_days": current_streak.longest_days,
            "last_active": current_streak.last_active.isoformat() if current_streak.last_active else None,
            "grace_used_month": current_streak.grace_used_month,
            "grace_available": current_streak.grace_available,
        },
        "weekly_progress": {
            "week_start": progress.week_start.isoformat(),
            "distance_m": progress.distance_m,
            "run_count": progress.run_count,
            "distance_goal_m": progress.distance_goal_m,
            "run_count_goal": progress.run_count_goal,
        },
        "lifetime": asdict(lifetime),
        "personal_records": [
            {
                "label": r.label,
                "distance_m": r.distance_m,
                "duration_seconds": r.duration_seconds,
                "pace_sec_per_km": r.pace_sec_per_km,
                "activity_id": r.activity_id,
                "achieved_at": r.achieved_at.isoformat() if r.achieved_at else None,
            }
            for r in records
        ],
    }


@router.get("/activities/{activity_id}/splits")
def get_activity_splits(activity_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    """Per-kilometre split times. Walks the GPS points cumulatively; when
    cumulative distance crosses k * 1000 m we record the time delta for that
    km. The final partial kilometre is included as a remainder entry."""
    from app.db.models import GpsPointModel
    import math

    candidate_ids = [activity_id, f"{user.id}:{activity_id}"]
    row = (
        db.query(Activity)
        .filter(Activity.id.in_(candidate_ids), Activity.user_id == user.id)
        .first()
    )
    if row is None:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="activity_not_found")
    points = (
        db.query(GpsPointModel)
        .filter(GpsPointModel.activity_id == row.id)
        .order_by(GpsPointModel.timestamp.asc())
        .all()
    )

    def haversine(p1, p2):
        R = 6_371_000
        lat1, lat2 = math.radians(p1.lat), math.radians(p2.lat)
        dlat = lat2 - lat1
        dlon = math.radians(p2.lng - p1.lng)
        a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
        return 2 * R * math.asin(math.sqrt(a))

    splits = []
    cumulative_m = 0.0
    last_km_mark_time = points[0].timestamp if points else None
    next_threshold = 1000.0
    for prev, cur in zip(points, points[1:]):
        seg = haversine(prev, cur)
        cumulative_m += seg
        while cumulative_m >= next_threshold:
            overshoot = cumulative_m - next_threshold
            ratio = (seg - overshoot) / seg if seg > 0 else 1
            split_time = prev.timestamp + (cur.timestamp - prev.timestamp) * ratio
            duration_seconds = (split_time - last_km_mark_time).total_seconds() if last_km_mark_time else 0
            km_index = int(next_threshold / 1000)
            splits.append({
                "km": km_index,
                "duration_seconds": int(duration_seconds),
                "pace_sec_per_km": int(duration_seconds),
            })
            last_km_mark_time = split_time
            next_threshold += 1000.0
    if points and cumulative_m % 1000 > 100:
        remainder = cumulative_m % 1000
        last_time = points[-1].timestamp
        duration_seconds = (last_time - last_km_mark_time).total_seconds() if last_km_mark_time else 0
        pace = int(duration_seconds * 1000 / remainder) if remainder > 0 else 0
        splits.append({
            "km": int(cumulative_m / 1000) + 1,
            "partial_m": int(remainder),
            "duration_seconds": int(duration_seconds),
            "pace_sec_per_km": pace,
        })
    return {"activity_id": activity_id, "splits": splits, "total_distance_m": int(cumulative_m)}


@router.get("/me/heatmap")
def get_heatmap(
    limit: int = 50,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> dict:
    """Per-cell capture frequency for the current user. Each row is one
    H3 cell the user has captured at least once, with how many capture
    events happened there and when the most recent one was.

    Driven from CaptureEventModel rather than ZoneCellModel.owner so we
    capture historical territory the user no longer holds — that's the
    point of a heatmap (where you've BEEN), not just current ownership."""
    rows = (
        db.query(
            CaptureEventModel.h3_cell_id,
            func.count(CaptureEventModel.id).label("capture_count"),
            func.max(CaptureEventModel.created_at).label("latest_capture_at"),
            func.sum(CaptureEventModel.points_awarded).label("total_points"),
        )
        .filter(CaptureEventModel.user_id == user.id)
        .group_by(CaptureEventModel.h3_cell_id)
        .order_by(func.count(CaptureEventModel.id).desc())
        .limit(limit)
        .all()
    )
    max_count = max((row.capture_count for row in rows), default=1)
    import h3
    items = []
    for row in rows:
        try:
            boundary = h3.cell_to_boundary(row.h3_cell_id)
            # h3 returns (lat, lng); flip to [lng, lat] to match TerritoryCell schema.
            boundary_lnglat = [[b[1], b[0]] for b in boundary]
        except Exception:
            boundary_lnglat = []
        items.append({
            "h3_cell_id": row.h3_cell_id,
            "capture_count": row.capture_count,
            "total_points": int(row.total_points or 0),
            "latest_capture_at": row.latest_capture_at.isoformat() if row.latest_capture_at else None,
            "intensity": row.capture_count / max_count,
            "boundary": boundary_lnglat,
        })
    return {
        "max_capture_count": max_count,
        "items": items,
    }


@router.get("/me/lifetime")
def get_lifetime_detail(db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    """Per-year breakdown + best-ever bests for the dedicated dashboard.
    Heavier than the home widget — own endpoint so we don't bloat /fitness/me."""
    from app.services.lifetime import lifetime_detail
    detail = lifetime_detail(db, user.id)
    return {
        "total_distance_m": detail.total_distance_m,
        "total_duration_seconds": detail.total_duration_seconds,
        "total_activities": detail.total_activities,
        "total_captures": detail.total_captures,
        "first_run_at": detail.first_run_at,
        "years": [
            {
                "year": y.year,
                "distance_m": y.distance_m,
                "duration_seconds": y.duration_seconds,
                "activities": y.activities,
                "captures": y.captures,
            }
            for y in detail.years
        ],
        "best": {
            "longest_distance_m": detail.best.longest_distance_m,
            "longest_duration_seconds": detail.best.longest_duration_seconds,
            "fastest_pace_sec_km": detail.best.fastest_pace_sec_km,
            "most_active_year": detail.best.most_active_year,
            "most_active_year_count": detail.best.most_active_year_count,
        },
    }


@router.get("/me/trophies")
def get_trophies(db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    """Aggregated hall-of-fame view: achievements, lifetime + per-run
    distance milestones, team-challenge wins, user-challenge P1 finishes.
    Sorted newest-first so the screen reads as a timeline."""
    from app.services.trophies import list_trophies
    return {"items": list_trophies(db, user.id)}


@router.get("/me/achievements")
def get_achievements(db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    return {"items": list_for_user(db, user.id)}


@router.get("/activities/{activity_id}/new-records")
def get_activity_new_records(activity_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    """Which milestone PBs (1k/5k/10k/half/marathon) this activity just set
    for the current user. Empty list means no personal record from this run.
    Called from PostActivitySummary to drive the NEW PB confetti badges."""
    candidate_ids = [activity_id, f"{user.id}:{activity_id}"]
    row = (
        db.query(Activity)
        .filter(Activity.id.in_(candidate_ids), Activity.user_id == user.id)
        .first()
    )
    if row is None:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="activity_not_found")
    return {"new_records": is_new_personal_record(db, row)}


@router.get("/activities/{activity_id}/calories")
def get_activity_calories(activity_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    """Per-activity calorie estimate. Lives under /fitness rather than
    /activities so the activities namespace stays focused on raw analysis."""
    candidate_ids = [activity_id, f"{user.id}:{activity_id}"]
    row = (
        db.query(Activity)
        .filter(Activity.id.in_(candidate_ids), Activity.user_id == user.id)
        .first()
    )
    if row is None:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="activity_not_found")
    return {
        "activity_id": activity_id,
        "kcal": estimate_calories(row, user.weight_kg),
        "weight_kg": user.weight_kg,
    }
