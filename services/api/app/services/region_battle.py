"""Pure scoring for the Bundesland battle — per-capita captures by home region,
computed on-read over an ISO-week window. No new tables.

A user's captures count for THEIR home Bundesland (User.region_code), regardless
of where the run physically happened. The window timestamp comes from
Activity.created_at (CaptureEventModel has no timestamp of its own).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, User
from app.services.regions import region_name

MIN_ACTIVE_MEMBERS = 3
# Only real captures count (mirrors the cells_captured semantics); refresh /
# private / blocked_* events are excluded.
COUNTED_CAPTURE_TYPES = ("neutral", "takeover")


def iso_week_window(now: datetime, which: str = "current") -> tuple[datetime, datetime]:
    """[start, end) for the current or previous ISO week (Monday 00:00 UTC)."""
    now = now.astimezone(timezone.utc) if now.tzinfo else now.replace(tzinfo=timezone.utc)
    monday = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    if which == "last":
        return monday - timedelta(days=7), monday
    return monday, monday + timedelta(days=7)


@dataclass(frozen=True)
class RegionScore:
    region_code: str
    total_captures: int
    active_members: int

    @property
    def score(self) -> float:
        return self.total_captures / self.active_members if self.active_members else 0.0

    @property
    def qualified(self) -> bool:
        return self.active_members >= MIN_ACTIVE_MEMBERS


def compute_region_scores(db: Session, start: datetime, end: datetime) -> list[RegionScore]:
    rows = (
        db.query(
            User.region_code.label("region_code"),
            func.count(CaptureEventModel.id).label("total"),
            func.count(func.distinct(CaptureEventModel.user_id)).label("active"),
        )
        .join(CaptureEventModel, CaptureEventModel.user_id == User.id)
        .join(Activity, Activity.id == CaptureEventModel.activity_id)
        .filter(
            User.region_code.isnot(None),
            CaptureEventModel.capture_type.in_(COUNTED_CAPTURE_TYPES),
            Activity.created_at >= start,
            Activity.created_at < end,
        )
        .group_by(User.region_code)
        .all()
    )
    return [RegionScore(r.region_code, int(r.total), int(r.active)) for r in rows]


def battle_entries(db: Session, start: datetime, end: datetime) -> list[dict]:
    """Ranked battle entries. Qualified regions (>= MIN_ACTIVE_MEMBERS) get a
    rank 1..N ordered by score desc, total desc, code asc; unqualified regions
    follow with rank=None ordered by score desc."""
    scores = compute_region_scores(db, start, end)
    qualified = sorted(
        (s for s in scores if s.qualified),
        key=lambda s: (-s.score, -s.total_captures, s.region_code),
    )
    unqualified = sorted(
        (s for s in scores if not s.qualified),
        key=lambda s: (-s.score, s.region_code),
    )
    entries: list[dict] = []
    for rank, s in enumerate(qualified, start=1):
        entries.append(_entry(s, rank))
    for s in unqualified:
        entries.append(_entry(s, None))
    return entries


def _entry(s: RegionScore, rank: int | None) -> dict:
    return {
        "rank": rank,
        "region_code": s.region_code,
        "name": region_name(s.region_code),
        "score": round(s.score, 3),
        "total_captures": s.total_captures,
        "active_members": s.active_members,
        "qualified": s.qualified,
    }


def iso_week_label(dt: datetime) -> str:
    """'YYYY-Www' ISO-week label for a datetime (e.g. 2026-W25)."""
    iso = dt.isocalendar()
    return f"{iso.year:04d}-W{iso.week:02d}"


def iso_week_window_for_label(label: str) -> tuple[datetime, datetime]:
    """[start, end) for an explicit 'YYYY-Www' label (Monday 00:00 UTC).
    Raises ValueError on a malformed or non-existent ISO week."""
    m = re.fullmatch(r"(\d{4})-W(\d{2})", label or "")
    if not m:
        raise ValueError(f"invalid ISO week label: {label!r}")
    monday = datetime.fromisocalendar(int(m.group(1)), int(m.group(2)), 1).replace(tzinfo=timezone.utc)
    return monday, monday + timedelta(days=7)


def month_label(dt: datetime) -> str:
    """'YYYY-MM' calendar-month label for a datetime."""
    return f"{dt.year:04d}-{dt.month:02d}"


def month_window_for_label(label: str) -> tuple[datetime, datetime]:
    """[start, end) for an explicit 'YYYY-MM' label (1st 00:00 UTC -> 1st of next
    month). Canonical window function. Raises ValueError on a malformed label."""
    m = re.fullmatch(r"(\d{4})-(\d{2})", label or "")
    if not m:
        raise ValueError(f"invalid month label: {label!r}")
    year, month = int(m.group(1)), int(m.group(2))
    if not 1 <= month <= 12:
        raise ValueError(f"invalid month label: {label!r}")
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    end = datetime(year + (month == 12), 1 if month == 12 else month + 1, 1, tzinfo=timezone.utc)
    return start, end


def month_window(now: datetime, which: str = "current") -> tuple[datetime, datetime]:
    """[start, end) for the current or previous calendar month. Thin alias that
    resolves a label and delegates to month_window_for_label (the canonical path)."""
    now = now.astimezone(timezone.utc) if now.tzinfo else now.replace(tzinfo=timezone.utc)
    if which == "last":
        first_this = datetime(now.year, now.month, 1, tzinfo=timezone.utc)
        prev = first_this - timedelta(days=1)  # last day of the previous month
        return month_window_for_label(month_label(prev))
    return month_window_for_label(month_label(now))
