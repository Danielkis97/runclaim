"""Derived fitness metrics — personal records, calorie estimation, streaks.

All functions here treat the `activities` table as the source of truth. No
extra storage; everything is computed on demand. Cheap enough at MVP scale
that we don't need denormalised aggregates yet.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Iterable

from sqlalchemy.orm import Session

from app.db.models import Activity, User

# MET (Metabolic Equivalent of Task) per activity type. Sources:
# - Compendium of Physical Activities (Ainsworth et al. 2011)
# - rough buckets, accurate to ±15%; fine for an MVP gamification stat.
MET_BY_TYPE: dict[str, float] = {
    "walk": 3.5,
    "power_walk": 5.0,
    "jog": 7.0,
    "run": 9.8,
}

PB_DISTANCES_M: list[tuple[str, float]] = [
    ("1k", 1_000.0),
    ("5k", 5_000.0),
    ("10k", 10_000.0),
    ("half_marathon", 21_097.5),
    ("marathon", 42_195.0),
]

DEFAULT_WEIGHT_KG = 75.0  # fallback used when the user hasn't set a weight


# ---------- calories ----------


def estimate_calories(activity: Activity, weight_kg: float | None) -> int:
    """Approximation: kcal = MET × weight_kg × duration_hours.

    Uses moving_duration to avoid counting paused / stopped time.
    Weight defaults to DEFAULT_WEIGHT_KG when the user hasn't filled it in,
    which keeps the number on the page rather than blanking it out.
    """
    met = MET_BY_TYPE.get(activity.type, 6.0)
    weight = float(weight_kg or DEFAULT_WEIGHT_KG)
    hours = (activity.moving_duration_seconds or activity.duration_seconds or 0) / 3600.0
    return max(0, int(round(met * weight * hours)))


# ---------- personal records ----------


@dataclass(frozen=True)
class PersonalRecord:
    label: str
    distance_m: float
    duration_seconds: int
    pace_sec_per_km: int
    activity_id: str
    achieved_at: datetime


@dataclass(frozen=True)
class LifetimeStats:
    total_distance_m: float
    total_duration_seconds: int
    total_activities: int
    fastest_pace_sec_per_km: int | None
    longest_distance_m: float
    longest_duration_seconds: int


def personal_records(db: Session, user_id: str) -> list[PersonalRecord]:
    """For each milestone distance, find the activity with the best pace
    that COVERED at least that distance.

    Cheap server-side aggregation; we don't sliding-window-search inside a
    single activity (e.g. fastest 5k inside a 10k run). That refinement is a
    later upgrade once we have GPS-point-level analysis.
    """
    activities = (
        db.query(Activity)
        .filter(Activity.user_id == user_id, Activity.is_valid_for_capture.in_([True, False]))
        .filter(Activity.analysis_status != "error")
        .all()
    )
    records: list[PersonalRecord] = []
    for label, target in PB_DISTANCES_M:
        eligible = [a for a in activities if (a.distance_m or 0) >= target and (a.avg_pace_sec_km or 0) > 0]
        if not eligible:
            continue
        best = min(eligible, key=lambda a: a.avg_pace_sec_km)
        records.append(PersonalRecord(
            label=label,
            distance_m=best.distance_m,
            duration_seconds=best.duration_seconds,
            pace_sec_per_km=best.avg_pace_sec_km,
            activity_id=best.id,
            achieved_at=best.started_at,
        ))
    return records


def is_new_personal_record(db: Session, activity: Activity) -> list[str]:
    """Labels of milestone distances where THIS activity sets a new PB.

    Called from PostActivitySummary so the UI can show a "NEW PB!" badge.
    A new PB happens when:
      - the activity covered the milestone distance
      - its avg_pace is faster than the previous best at that milestone
        (or no previous activity covered that milestone)
    """
    if (activity.avg_pace_sec_km or 0) <= 0:
        return []
    previous = (
        db.query(Activity)
        .filter(
            Activity.user_id == activity.user_id,
            Activity.id != activity.id,
            Activity.analysis_status != "error",
        )
        .all()
    )
    new_records: list[str] = []
    for label, target in PB_DISTANCES_M:
        if (activity.distance_m or 0) < target:
            continue
        prev_best = min(
            (a.avg_pace_sec_km for a in previous if (a.distance_m or 0) >= target and (a.avg_pace_sec_km or 0) > 0),
            default=None,
        )
        if prev_best is None or activity.avg_pace_sec_km < prev_best:
            new_records.append(label)
    return new_records


def lifetime_stats(db: Session, user_id: str) -> LifetimeStats:
    activities = (
        db.query(Activity)
        .filter(Activity.user_id == user_id, Activity.analysis_status != "error")
        .all()
    )
    if not activities:
        return LifetimeStats(0.0, 0, 0, None, 0.0, 0)
    paces = [a.avg_pace_sec_km for a in activities if (a.avg_pace_sec_km or 0) > 0]
    return LifetimeStats(
        total_distance_m=sum(a.distance_m or 0 for a in activities),
        total_duration_seconds=sum(a.duration_seconds or 0 for a in activities),
        total_activities=len(activities),
        fastest_pace_sec_per_km=min(paces) if paces else None,
        longest_distance_m=max((a.distance_m or 0) for a in activities),
        longest_duration_seconds=max((a.duration_seconds or 0) for a in activities),
    )


# ---------- streaks ----------


@dataclass(frozen=True)
class StreakSummary:
    current_days: int
    longest_days: int
    last_active: date | None
    grace_used_month: str | None = None
    grace_available: bool = True


def streak(
    db: Session,
    user_id: str,
    today: date | None = None,
    *,
    persist_grace: bool = False,
) -> StreakSummary:
    """Current consecutive-days streak using `Activity.started_at::date`.

    Streak insurance: if the user has *not* already burned a grace day in
    the current month, exactly one missing day inside the streak counts as
    a freebie. The grace gets *consumed* when the freebie is actually used
    to bridge a real gap (not just because the gap doesn't exist). We only
    persist the consumption when ``persist_grace`` is set — read paths from
    /fitness/streak run with persist_grace=False so the field can be
    inspected without side effects.
    """
    today = today or datetime.now(timezone.utc).date()
    from app.db.models import User as _User  # local to avoid circular import at import time
    user = db.get(_User, user_id)
    grace_used_month = user.streak_grace_used_month if user else None
    current_month_key = today.strftime("%Y-%m")
    grace_available_for_this_month = grace_used_month != current_month_key

    activities = (
        db.query(Activity.started_at)
        .filter(Activity.user_id == user_id, Activity.analysis_status != "error")
        .all()
    )
    days = sorted({_to_date(row[0]) for row in activities}, reverse=True)
    if not days:
        return StreakSummary(0, 0, None, grace_used_month, grace_available_for_this_month)

    current = 0
    grace_consumed_now = False
    # Anchor: either today or yesterday counts as "still alive".
    # If today isn't a run-day but yesterday is, we treat today as still on.
    if days[0] == today or days[0] == today - timedelta(days=1):
        cursor = days[0]
        grace_can_be_used = grace_available_for_this_month
        for d in days:
            if d == cursor:
                current += 1
                cursor = d - timedelta(days=1)
                continue
            if d < cursor:
                # gap. One grace day can bridge EXACTLY one missing day in the
                # current month. Only burn the grace when it actually reconnects
                # the streak: a >= 2-day gap can't be saved by a single freebie,
                # so leave the grace untouched instead of wasting the user's
                # monthly insurance on a streak that breaks anyway.
                if (
                    grace_can_be_used
                    and cursor.strftime("%Y-%m") == current_month_key
                    and d == cursor - timedelta(days=1)
                ):
                    grace_can_be_used = False
                    grace_consumed_now = True
                    current += 1
                    cursor = d - timedelta(days=1)
                    continue
                break

    longest = _longest_run(days)

    if persist_grace and grace_consumed_now and user is not None:
        user.streak_grace_used_month = current_month_key
        try:
            db.commit()
        except Exception:
            db.rollback()
        grace_used_month = current_month_key
        grace_available_for_this_month = False

    # grace_available reflects the *persisted* state — i.e. whether a future
    # call would have grace to draw on. A transient consumption in this call
    # without persist_grace doesn't flip the flag.
    return StreakSummary(
        current_days=current,
        longest_days=longest,
        last_active=days[0],
        grace_used_month=grace_used_month,
        grace_available=grace_used_month != current_month_key,
    )


def _longest_run(days_desc: list[date]) -> int:
    longest = 1
    current = 1
    for i in range(1, len(days_desc)):
        if days_desc[i - 1] - days_desc[i] == timedelta(days=1):
            current += 1
            longest = max(longest, current)
        else:
            current = 1
    return longest


def _to_date(value: datetime) -> date:
    if value.tzinfo is None:
        return value.date()
    return value.astimezone(timezone.utc).date()


# ---------- weekly goal progress ----------


@dataclass(frozen=True)
class WeeklyProgress:
    week_start: date
    distance_m: float
    run_count: int
    distance_goal_m: float | None
    run_count_goal: int | None


def weekly_progress(db: Session, user: User, today: date | None = None) -> WeeklyProgress:
    today = today or datetime.now(timezone.utc).date()
    monday = today - timedelta(days=today.weekday())
    activities = (
        db.query(Activity)
        .filter(
            Activity.user_id == user.id,
            Activity.analysis_status != "error",
            Activity.started_at >= datetime(monday.year, monday.month, monday.day, tzinfo=timezone.utc),
        )
        .all()
    )
    return WeeklyProgress(
        week_start=monday,
        distance_m=sum(a.distance_m or 0 for a in activities),
        run_count=len(activities),
        distance_goal_m=user.weekly_distance_goal_m,
        run_count_goal=user.weekly_run_count_goal,
    )
