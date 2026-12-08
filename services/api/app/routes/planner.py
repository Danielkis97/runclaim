"""Workout-planner CRUD.

One row per (user_id, scheduled_date) — the unique index gates against
double-scheduling. Reminders are picked up by the existing internal
reminder cron and pushed the morning of (see services/reminders.py).
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import Activity, PlannedWorkout, User, now_utc
from app.db.session import get_db
from app.services.auth import get_current_user

router = APIRouter(prefix="/planner", tags=["planner"])

VALID_WORKOUT_TYPES = {"easy", "tempo", "intervals", "long", "rest", "race"}


class UpsertPlanBody(BaseModel):
    scheduled_date: date
    workout_type: str = Field(min_length=1, max_length=32)
    target_distance_m: float | None = Field(default=None, ge=0, le=200_000)
    target_pace_sec_km: int | None = Field(default=None, ge=120, le=1200)
    note: str | None = Field(default=None, max_length=500)


def _to_dict(row: PlannedWorkout) -> dict:
    return {
        "id": row.id,
        "scheduled_date": row.scheduled_date.isoformat(),
        "workout_type": row.workout_type,
        "target_distance_m": row.target_distance_m,
        "target_pace_sec_km": row.target_pace_sec_km,
        "note": row.note,
        "completed_at": row.completed_at.isoformat() if row.completed_at else None,
        "completed_activity_id": row.completed_activity_id,
    }


@router.get("/week")
def get_week(
    start: date | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Returns the 7 rows for the week starting on `start` (defaults to the
    current Monday). Missing days return null entries so the client can
    render a stable 7-cell grid without extra logic."""
    today = datetime.now(timezone.utc).date()
    week_start = start or (today - timedelta(days=today.weekday()))
    rows = (
        db.query(PlannedWorkout)
        .filter(
            PlannedWorkout.user_id == user.id,
            PlannedWorkout.scheduled_date >= week_start,
            PlannedWorkout.scheduled_date < week_start + timedelta(days=7),
        )
        .all()
    )
    by_date = {row.scheduled_date: row for row in rows}
    days = []
    for i in range(7):
        d = week_start + timedelta(days=i)
        row = by_date.get(d)
        days.append({"date": d.isoformat(), "plan": _to_dict(row) if row else None})
    return {"week_start": week_start.isoformat(), "days": days}


@router.put("/day")
def upsert_day(
    payload: UpsertPlanBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    if payload.workout_type not in VALID_WORKOUT_TYPES:
        raise HTTPException(status_code=400, detail="invalid_workout_type")
    existing = (
        db.query(PlannedWorkout)
        .filter(
            PlannedWorkout.user_id == user.id,
            PlannedWorkout.scheduled_date == payload.scheduled_date,
        )
        .first()
    )
    if existing is not None:
        existing.workout_type = payload.workout_type
        existing.target_distance_m = payload.target_distance_m
        existing.target_pace_sec_km = payload.target_pace_sec_km
        existing.note = payload.note
        db.commit()
        db.refresh(existing)
        return _to_dict(existing)
    row = PlannedWorkout(
        user_id=user.id,
        scheduled_date=payload.scheduled_date,
        workout_type=payload.workout_type,
        target_distance_m=payload.target_distance_m,
        target_pace_sec_km=payload.target_pace_sec_km,
        note=payload.note,
        created_at=now_utc(),
    )
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="already_planned")
    db.refresh(row)
    return _to_dict(row)


@router.delete("/day/{plan_id}", status_code=204)
def delete_day(
    plan_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    row = db.get(PlannedWorkout, plan_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="plan_not_found")
    db.delete(row)
    db.commit()


def mark_completed_for_activity(db: Session, activity: Activity) -> None:
    """Called after a fresh activity is analysed. If the user had a planned
    workout for the same UTC date, mark it complete by linking the activity.
    Best-effort — never raises."""
    if activity.started_at is None:
        return
    try:
        plan = (
            db.query(PlannedWorkout)
            .filter(
                PlannedWorkout.user_id == activity.user_id,
                PlannedWorkout.scheduled_date == activity.started_at.date(),
                PlannedWorkout.completed_at.is_(None),
            )
            .first()
        )
        if plan is not None:
            plan.completed_at = now_utc()
            plan.completed_activity_id = activity.id
            db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
