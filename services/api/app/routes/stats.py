from __future__ import annotations

from collections import Counter
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, GroupCaptureCredit, RegionAward, SeasonAward, SeasonModel, User
from app.db.session import get_db
from app.services.monthly_recap import compute_monthly_recap
from app.services.region_battle import COUNTED_CAPTURE_TYPES, iso_week_window, iso_week_window_for_label, month_window, month_window_for_label
from app.services.weekly_recap import compute_weekly_recap
from app.services.achievements import list_for_user
from app.services.auth import get_current_user
from app.services.season_settlement import list_awards_for_user
from app.services.region_settlement import list_region_awards_for_user

router = APIRouter(prefix="/stats", tags=["stats"])


@router.get("/achievements")
def get_achievements(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    items = list_for_user(db, user.id)
    return {
        "total": len(items),
        "unlocked": sum(1 for i in items if i["unlocked"]),
        "items": items,
    }

WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


@router.get("/personal")
def personal_stats(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Aggregates the user's lifetime activities into headline numbers, a
    12-week trailing distance series, and weekday counts. Cheap enough to
    compute on read; cache if it ever shows up in a profiler."""
    activities = (
        db.query(Activity)
        .filter(Activity.user_id == user.id, Activity.analysis_status != "error")
        .order_by(Activity.created_at.desc())
        .all()
    )

    return {
        "records": _records(db, user, activities),
        "weekly_distance": _weekly_distance(activities, weeks=12),
        "active_weekdays": _active_weekdays(activities),
        "totals": {
            "activities": len(activities),
            "distance_m": int(sum(a.distance_m or 0 for a in activities)),
            "duration_seconds": int(sum(a.duration_seconds or 0 for a in activities)),
        },
    }


def _records(db: Session, user: User, activities: list[Activity]) -> dict:
    longest = max((a.distance_m or 0 for a in activities), default=0.0)
    fastest_pace = min(
        (a.avg_pace_sec_km for a in activities if a.avg_pace_sec_km and a.distance_m and a.distance_m >= 500),
        default=None,
    )
    most_captures_week = _most_captures_in_any_week(db, user)
    group_co_captures = (
        db.query(GroupCaptureCredit).filter(GroupCaptureCredit.co_user_id == user.id).count()
    )
    return {
        "longest_run_m": int(longest),
        "fastest_pace_sec_km": int(fastest_pace) if fastest_pace else None,
        "most_captures_in_week": most_captures_week,
        "group_co_captures": int(group_co_captures),
    }


def _most_captures_in_any_week(db: Session, user: User) -> int:
    # Cheap-ish: bucket all the user's capture events by ISO week, then take
    # the max. For users with hundreds of captures this still rounds to ms.
    rows = (
        db.query(CaptureEventModel.created_at)
        .filter(CaptureEventModel.user_id == user.id)
        .all()
    )
    counts: dict[tuple[int, int], int] = {}
    for (ts,) in rows:
        if ts is None:
            continue
        iso_year, iso_week, _ = ts.isocalendar()
        key = (iso_year, iso_week)
        counts[key] = counts.get(key, 0) + 1
    return max(counts.values(), default=0)


def _activity_moment(a: Activity) -> datetime | None:
    """When the run actually happened — NOT when its row was written. A run done
    Tuesday but synced Friday (offline upload, Strava backfill, delayed sync)
    must land on Tuesday. Mirrors the /recap endpoint, which already filters by
    started_at. Falls back to created_at only when started_at is missing."""
    return a.started_at or a.created_at


def _weekly_distance(activities: list[Activity], weeks: int) -> list[dict]:
    today = datetime.now(timezone.utc).date()
    monday = today - timedelta(days=today.weekday())
    out: list[dict] = []
    for offset in range(weeks - 1, -1, -1):
        week_start = monday - timedelta(days=offset * 7)
        week_end = week_start + timedelta(days=7)
        total = 0.0
        for a in activities:
            moment = _activity_moment(a)
            if moment is None:
                continue
            d = moment.date()
            if week_start <= d < week_end:
                total += a.distance_m or 0
        out.append({"week_start": week_start.isoformat(), "distance_m": int(total)})
    return out


def _active_weekdays(activities: list[Activity]) -> dict[str, int]:
    out = {key: 0 for key in WEEKDAY_KEYS}
    for a in activities:
        moment = _activity_moment(a)
        if moment is None:
            continue
        out[WEEKDAY_KEYS[moment.weekday()]] += 1
    return out


def _recap_prestige(db: Session, user_id: str, start: datetime, end: datetime) -> dict:
    """Year-scoped prestige for the Year-in-Review: counts of the caller's
    SeasonAwards (all + champion-tier) and the RegionAward titles, filtered to
    the [start, end) year window via the stored datetimes (never period_label)."""
    season_awards = (
        db.query(SeasonAward)
        .join(SeasonModel, SeasonModel.id == SeasonAward.season_id)
        .filter(SeasonAward.user_id == user_id, SeasonModel.starts_at >= start, SeasonModel.starts_at < end)
        .all()
    )
    season_champion_count = sum(1 for a in season_awards if a.tier == "champion")
    region_awards = (
        db.query(RegionAward)
        .filter(RegionAward.user_id == user_id, RegionAward.period_start >= start, RegionAward.period_start < end)
        .order_by(RegionAward.period_start.desc(), RegionAward.id.desc())
        .all()
    )
    region_titles = [{"period_label": r.period_label, "region_name": r.region_name} for r in region_awards]
    return {
        "season_award_count": len(season_awards),
        "season_champion_count": season_champion_count,
        "region_titles": region_titles,
        "region_title_count": len(region_titles),
    }


@router.get("/recap")
def recap(
    year: int = Query(default=None, ge=2024, le=2100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Year-in-review-style highlights. If `year` is omitted we default to
    the current calendar year. Empty years return a payload with zeros so
    the UI can render gracefully (no 404)."""
    now = datetime.now(timezone.utc)
    target_year = year if year is not None else now.year
    start = datetime(target_year, 1, 1, tzinfo=timezone.utc)
    end = datetime(target_year + 1, 1, 1, tzinfo=timezone.utc)
    activities = (
        db.query(Activity)
        .filter(
            Activity.user_id == user.id,
            Activity.analysis_status != "error",
            Activity.started_at >= start,
            Activity.started_at < end,
        )
        .order_by(Activity.distance_m.desc())
        .all()
    )
    captures = (
        db.query(CaptureEventModel)
        .join(Activity, Activity.id == CaptureEventModel.activity_id)
        .filter(
            CaptureEventModel.user_id == user.id,
            # Real captures only (neutral + takeover); blocked / refresh / private
            # events also live here and would inflate the year's capture headline.
            CaptureEventModel.capture_type.in_(COUNTED_CAPTURE_TYPES),
            Activity.started_at >= start,
            Activity.started_at < end,
        )
        .all()
    )

    total_distance_m = int(sum(a.distance_m or 0 for a in activities))
    total_duration_seconds = int(sum(a.duration_seconds or 0 for a in activities))
    total_activities = len(activities)
    total_captures = len(captures)
    touch_captures = sum(1 for c in captures if c.capture_mode == "touch")
    longest = activities[0] if activities else None

    # Best month — bucket by ISO month, pick the one with the most km.
    by_month: Counter[str] = Counter()
    for a in activities:
        if a.started_at is None:
            continue
        key = f"{a.started_at.year:04d}-{a.started_at.month:02d}"
        by_month[key] += int(a.distance_m or 0)
    best_month, best_month_distance = ("", 0)
    if by_month:
        best_month, best_month_distance = by_month.most_common(1)[0]

    # Active weekdays as a count map; the heaviest weekday gets surfaced too.
    weekday_counts = _active_weekdays(activities)
    heaviest_weekday = max(weekday_counts.items(), key=lambda kv: kv[1], default=(None, 0))

    distinct_regions = len({a.region_code for a in activities if a.region_code})

    group_co_captures = (
        db.query(GroupCaptureCredit)
        .filter(
            GroupCaptureCredit.co_user_id == user.id,
            GroupCaptureCredit.credited_at >= start,
            GroupCaptureCredit.credited_at < end,
        )
        .count()
    )

    return {
        "year": target_year,
        "totals": {
            "activities": total_activities,
            "distance_m": total_distance_m,
            "duration_seconds": total_duration_seconds,
            "captures": total_captures,
            "touch_captures": touch_captures,
            "group_co_captures": int(group_co_captures),
            "distinct_regions": distinct_regions,
        },
        "longest_run": (
            {
                "distance_m": int(longest.distance_m or 0),
                "duration_seconds": int(longest.duration_seconds or 0),
                "started_at": longest.started_at.isoformat() if longest.started_at else None,
            }
            if longest is not None
            else None
        ),
        "best_month": (
            {"key": best_month, "distance_m": int(best_month_distance)}
            if best_month
            else None
        ),
        "heaviest_weekday": (
            {"key": heaviest_weekday[0], "count": int(heaviest_weekday[1])}
            if heaviest_weekday[0]
            else None
        ),
        "prestige": _recap_prestige(db, user.id, start, end),
    }


@router.get("/weekly-recap")
def weekly_recap(
    week: str = Query(default="last"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Weekly recap for the caller. week=current (in-progress, is_final=false),
    week=last (the closed week, is_final=true), or an explicit 'YYYY-Www'."""
    now = datetime.now(timezone.utc)
    if week == "current":
        start, end = iso_week_window(now, "current")
        is_final = False
    elif week == "last":
        start, end = iso_week_window(now, "last")
        is_final = True
    else:
        try:
            start, end = iso_week_window_for_label(week)
        except ValueError:
            raise HTTPException(status_code=400, detail="invalid_week")
        is_final = end <= now
    return compute_weekly_recap(db, user, start, end, is_final)


@router.get("/monthly-recap")
def monthly_recap(
    month: str = Query(default="last"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Monthly recap for the caller. month=current (in-progress, is_final=false),
    month=last (the closed month, is_final=true), or an explicit 'YYYY-MM'."""
    now = datetime.now(timezone.utc)
    if month == "current":
        start, end = month_window(now, "current")
        is_final = False
    elif month == "last":
        start, end = month_window(now, "last")
        is_final = True
    else:
        try:
            start, end = month_window_for_label(month)
        except ValueError:
            raise HTTPException(status_code=400, detail="invalid_month")
        is_final = end <= now
    return compute_monthly_recap(db, user, start, end, is_final)


@router.get("/season-awards")
def season_awards(
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """The caller's permanent season prestige awards, newest season first."""
    return {
        "awards": list_awards_for_user(db, user.id, limit, offset),
        "limit": limit,
        "offset": offset,
    }


@router.get("/region-awards")
def region_awards(
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """The caller's permanent Bundesland-Champion awards, newest month first."""
    return {
        "awards": list_region_awards_for_user(db, user.id, limit, offset),
        "limit": limit,
        "offset": offset,
    }
