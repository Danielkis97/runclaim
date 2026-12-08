"""Server-driven push reminders.

Designed to be called from a cron-like trigger every 15-30 minutes via
`POST /internal/run-reminders` (gated by a shared secret). The service is
idempotent: it deduplicates by per-user-per-day-per-category against the
existing `notification_log` table, so a hung cron firing twice doesn't
double-push the user.

Two reminder categories:

- `streak_reminder` — user has an active streak (>= 3 days), local hour is
  in the evening window (default 17-22 UTC), and they haven't logged a run
  today. Fires once per UTC day.
- `goal_reminder` — it's the last day of the week (Sunday) and the user's
  weekly distance goal is set but unmet at 50%+ of the target. Fires once
  per UTC week.

We approximate "local" hour with UTC for now — the same shortcut the
streak math already takes. Good enough for MVP; revisit when we have a
timezone column on User.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime, time, timedelta, timezone

from sqlalchemy.orm import Session

from app.db.models import Activity, NotificationLog, PlannedWorkout, PushToken, User, now_utc
from app.services.fitness import streak, weekly_progress
from app.services.push import send_to_user

DEFAULT_EVENING_START_HOUR = 17
DEFAULT_EVENING_END_HOUR = 22


@dataclass(frozen=True)
class ReminderRunResult:
    streak_pushes: int
    goal_pushes: int
    plan_pushes: int
    candidates_seen: int


def _already_sent_today(db: Session, user_id: str, category: str, day_start: datetime) -> bool:
    return (
        db.query(NotificationLog)
        .filter(
            NotificationLog.user_id == user_id,
            NotificationLog.category == category,
            NotificationLog.created_at >= day_start,
        )
        .first()
        is not None
    )


def _ran_today(db: Session, user_id: str, day_start: datetime) -> bool:
    return (
        db.query(Activity)
        .filter(
            Activity.user_id == user_id,
            Activity.analysis_status != "error",
            Activity.started_at >= day_start,
        )
        .first()
        is not None
    )


def run_reminders(db: Session, now: datetime | None = None) -> ReminderRunResult:
    now = now or datetime.now(timezone.utc)
    today = now.date()
    day_start = datetime.combine(today, time.min, tzinfo=timezone.utc)
    week_start = today - timedelta(days=today.weekday())
    week_start_dt = datetime.combine(week_start, time.min, tzinfo=timezone.utc)

    evening_start = int(os.getenv("REMINDER_EVENING_START_HOUR", DEFAULT_EVENING_START_HOUR))
    evening_end = int(os.getenv("REMINDER_EVENING_END_HOUR", DEFAULT_EVENING_END_HOUR))
    morning_start = int(os.getenv("REMINDER_MORNING_START_HOUR", 6))
    morning_end = int(os.getenv("REMINDER_MORNING_END_HOUR", 11))

    in_streak_window = evening_start <= now.hour < evening_end
    is_sunday = now.weekday() == 6
    # Goal-reminder runs on Sunday afternoon onward — earlier is annoying.
    in_goal_window = is_sunday and now.hour >= evening_start
    # Planner reminders fire in the morning (06-11 UTC) so users see the
    # workout note before they head out.
    in_plan_window = morning_start <= now.hour < morning_end

    # Only consider users who actually have a push token; spares us pointless
    # streak/weekly_progress math for accounts that wouldn't receive anything.
    candidate_ids = {row[0] for row in db.query(PushToken.user_id).distinct().all()}
    streak_count = 0
    goal_count = 0
    plan_count = 0

    for user_id in candidate_ids:
        user = db.get(User, user_id)
        if user is None:
            continue

        if in_streak_window and not _already_sent_today(db, user_id, "streak_reminder", day_start):
            summary = streak(db, user_id, today=today)
            if summary.current_days >= 3 and not _ran_today(db, user_id, day_start):
                streak_count += send_to_user(
                    db,
                    user_id,
                    "Streak in Gefahr",
                    f"Du läufst seit {summary.current_days} Tagen. Heute noch Schritte machen?",
                    data={"deeplink": "home"},
                    category="streak_reminder",
                    # Fire once per user per UTC day, even if the cron overlaps.
                    dedup_key=f"{user_id}:streak_reminder:{today.isoformat()}",
                )

        if (
            in_goal_window
            and user.weekly_distance_goal_m
            and not _already_sent_today(db, user_id, "goal_reminder", week_start_dt)
        ):
            wp = weekly_progress(db, user, today=today)
            if wp.distance_goal_m and 0.5 <= (wp.distance_m / wp.distance_goal_m) < 1.0:
                remaining_km = max(0, (wp.distance_goal_m - wp.distance_m) / 1000)
                goal_count += send_to_user(
                    db,
                    user_id,
                    "Wochenziel fast geschafft",
                    f"Noch {remaining_km:.1f} km bis zum Wochenziel. Heute Abend ein Loop?",
                    data={"deeplink": "stats"},
                    category="goal_reminder",
                    # Fire once per user per ISO week, even if the cron overlaps.
                    dedup_key=f"{user_id}:goal_reminder:{week_start.isoformat()}",
                )

        if in_plan_window:
            plan = (
                db.query(PlannedWorkout)
                .filter(
                    PlannedWorkout.user_id == user_id,
                    PlannedWorkout.scheduled_date == today,
                    PlannedWorkout.reminder_sent_at.is_(None),
                    PlannedWorkout.completed_at.is_(None),
                )
                .first()
            )
            if plan is not None and plan.workout_type != "rest":
                body = _plan_summary(plan)
                sent = send_to_user(
                    db,
                    user_id,
                    f"Heute: {plan.workout_type.capitalize()}",
                    body,
                    data={"deeplink": "planner", "plan_id": plan.id},
                    category="plan_reminder",
                    # One reminder per planned workout, ever (plan.id is unique).
                    dedup_key=f"{user_id}:plan_reminder:{plan.id}",
                )
                if sent:
                    plan.reminder_sent_at = now
                    db.commit()
                    plan_count += sent

    return ReminderRunResult(
        streak_pushes=streak_count,
        goal_pushes=goal_count,
        plan_pushes=plan_count,
        candidates_seen=len(candidate_ids),
    )


def _plan_summary(plan: PlannedWorkout) -> str:
    bits: list[str] = []
    if plan.target_distance_m:
        bits.append(f"{plan.target_distance_m / 1000:.1f} km")
    if plan.target_pace_sec_km:
        m, s = divmod(plan.target_pace_sec_km, 60)
        bits.append(f"@ {m}:{s:02d}/km")
    if plan.note:
        bits.append(plan.note[:100])
    return " · ".join(bits) if bits else "Auf gehts."
