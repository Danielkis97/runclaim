"""Lapsed-user comeback nudge — a daily, opt-out, one-per-lapse-episode push for
users who ran before but have gone quiet >= COMEBACK_THRESHOLD_DAYS. Mirrors
reminders.py; reuses send_to_user + notification_log. No new table. Soft,
positive copy only (no loss-framing). Lapse is measured on Activity.started_at."""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, NotificationLog, PushToken, User
from app.services.fitness import streak
from app.services.push import is_category_muted, send_to_user


def _last_activity_at(db: Session, user_id: str) -> datetime | None:
    """Most recent non-error Activity.started_at, normalized to UTC-aware
    (SQLite returns tz-naive on read-back; the caller compares it to an aware
    cutoff)."""
    last = (
        db.query(func.max(Activity.started_at))
        .filter(Activity.user_id == user_id, Activity.analysis_status != "error")
        .scalar()
    )
    if last is None:
        return None
    if last.tzinfo is None:
        last = last.replace(tzinfo=timezone.utc)
    return last


def _already_nudged_since(db: Session, user_id: str, since: datetime) -> bool:
    return (
        db.query(NotificationLog)
        .filter(
            NotificationLog.user_id == user_id,
            NotificationLog.category == "comeback_nudge",
            NotificationLog.created_at >= since,
        )
        .first()
        is not None
    )


def _comeback_copy(db: Session, user: User, last: datetime, now: datetime) -> tuple[str, str]:
    days = (now - last).days  # whole calendar days (floor): 14d 2h -> 14
    if days > 365:
        body = "Deine letzte Tour ist über einem Jahr her."
    else:
        body = f"Deine letzte Tour ist {days} Tage her."
    longest = streak(db, user.id).longest_days
    if longest >= 3:
        body += f" Deine Bestserie: {longest} Tage — Zeit für eine neue."
    return "Wir vermissen dich! 👋", body


@dataclass(frozen=True)
class ComebackRunResult:
    candidates_seen: int
    lapsed_users: int
    pushes_sent: int
    already_nudged: int
    muted_users: int


def run_comeback_nudges(db: Session, now: datetime | None = None) -> ComebackRunResult:
    now = now or datetime.now(timezone.utc)
    threshold_days = int(os.getenv("COMEBACK_THRESHOLD_DAYS", "14"))
    cutoff = now - timedelta(days=threshold_days)
    candidate_ids = {row[0] for row in db.query(PushToken.user_id).distinct().all()}
    lapsed_users = pushes_sent = already_nudged = muted_users = 0
    for user_id in candidate_ids:
        user = db.get(User, user_id)
        if user is None or user.is_banned:
            continue
        last = _last_activity_at(db, user_id)
        if last is None or last > cutoff:   # never activated, or still active
            continue
        lapsed_users += 1
        if _already_nudged_since(db, user_id, last):
            already_nudged += 1
            continue
        if is_category_muted(user, "comeback_nudge"):
            muted_users += 1
            continue
        title, body = _comeback_copy(db, user, last, now)
        pushes_sent += send_to_user(
            db, user_id, title, body,
            data={"deeplink": "home"},
            category="comeback_nudge",
            dedup_key=f"{user_id}:comeback_nudge:{last.isoformat()}",
        )
    return ComebackRunResult(len(candidate_ids), lapsed_users, pushes_sent, already_nudged, muted_users)
