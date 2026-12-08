"""Lifetime stats dashboard data — totals + per-year breakdown + best ever.

Built over Activity rows; no additional schema. Year buckets are UTC
calendar years to stay aligned with the existing year-in-review endpoint.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel
from app.services.region_battle import COUNTED_CAPTURE_TYPES


@dataclass(frozen=True)
class YearTotals:
    year: int
    distance_m: float
    duration_seconds: int
    activities: int
    captures: int


@dataclass(frozen=True)
class LifetimeBest:
    longest_distance_m: float
    longest_duration_seconds: int
    fastest_pace_sec_km: int | None
    most_active_year: int | None
    most_active_year_count: int


@dataclass(frozen=True)
class LifetimeDetail:
    total_distance_m: float
    total_duration_seconds: int
    total_activities: int
    total_captures: int
    first_run_at: str | None
    years: list[YearTotals]
    best: LifetimeBest


def _year_of(value: datetime) -> int:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).year


def lifetime_detail(db: Session, user_id: str) -> LifetimeDetail:
    activities = (
        db.query(Activity)
        .filter(Activity.user_id == user_id, Activity.analysis_status != "error")
        .order_by(Activity.started_at.asc())
        .all()
    )
    if not activities:
        return LifetimeDetail(
            total_distance_m=0.0,
            total_duration_seconds=0,
            total_activities=0,
            total_captures=0,
            first_run_at=None,
            years=[],
            best=LifetimeBest(0.0, 0, None, None, 0),
        )

    capture_counts_by_activity = dict(
        db.query(CaptureEventModel.activity_id, _count_id())
        # Real captures only — exclude blocked / refresh / private events so the
        # lifetime "captures" totals match the leaderboard / region-battle count.
        .filter(
            CaptureEventModel.user_id == user_id,
            CaptureEventModel.capture_type.in_(COUNTED_CAPTURE_TYPES),
        )
        .group_by(CaptureEventModel.activity_id)
        .all()
    )

    per_year_distance: dict[int, float] = defaultdict(float)
    per_year_duration: dict[int, int] = defaultdict(int)
    per_year_count: dict[int, int] = defaultdict(int)
    per_year_captures: dict[int, int] = defaultdict(int)

    longest_distance = 0.0
    longest_duration = 0
    fastest_pace: int | None = None

    for a in activities:
        if a.started_at is None:
            continue
        y = _year_of(a.started_at)
        per_year_distance[y] += float(a.distance_m or 0)
        per_year_duration[y] += int(a.duration_seconds or 0)
        per_year_count[y] += 1
        per_year_captures[y] += int(capture_counts_by_activity.get(a.id, 0) or 0)
        longest_distance = max(longest_distance, float(a.distance_m or 0))
        longest_duration = max(longest_duration, int(a.duration_seconds or 0))
        pace = int(a.avg_pace_sec_km or 0)
        if pace > 0 and (fastest_pace is None or pace < fastest_pace):
            fastest_pace = pace

    years = sorted(per_year_count.keys())
    year_totals = [
        YearTotals(
            year=y,
            distance_m=per_year_distance[y],
            duration_seconds=per_year_duration[y],
            activities=per_year_count[y],
            captures=per_year_captures[y],
        )
        for y in years
    ]
    most_active_year = max(year_totals, key=lambda y: y.activities) if year_totals else None
    return LifetimeDetail(
        total_distance_m=sum(t.distance_m for t in year_totals),
        total_duration_seconds=sum(t.duration_seconds for t in year_totals),
        total_activities=sum(t.activities for t in year_totals),
        total_captures=sum(t.captures for t in year_totals),
        first_run_at=activities[0].started_at.isoformat() if activities[0].started_at else None,
        years=year_totals,
        best=LifetimeBest(
            longest_distance_m=longest_distance,
            longest_duration_seconds=longest_duration,
            fastest_pace_sec_km=fastest_pace,
            most_active_year=most_active_year.year if most_active_year else None,
            most_active_year_count=most_active_year.activities if most_active_year else 0,
        ),
    )


def _count_id():
    """Tiny wrapper so the import surface is small — keeps func.count out of
    the public API of this module."""
    from sqlalchemy import func
    from app.db.models import CaptureEventModel as _CE
    return func.count(_CE.id)
