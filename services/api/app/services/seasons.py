from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.db.models import SeasonModel


def get_or_create_current_season(db: Session, season_type: str, now: datetime | None = None) -> SeasonModel:
    now = now or datetime.now(timezone.utc)
    starts, ends, name = _season_window(season_type, now)
    season = db.query(SeasonModel).filter(SeasonModel.type == season_type, SeasonModel.starts_at == starts, SeasonModel.ends_at == ends).first()
    if season:
        return season
    season = SeasonModel(name=name, type=season_type, starts_at=starts, ends_at=ends, status="active")
    db.add(season)
    db.flush()
    return season


def current_seasons(db: Session, now: datetime | None = None) -> list[SeasonModel]:
    return [get_or_create_current_season(db, kind, now) for kind in ("daily", "weekly", "monthly")]


def _season_window(season_type: str, now: datetime) -> tuple[datetime, datetime, str]:
    now = now.astimezone(timezone.utc)
    if season_type == "daily":
        start = datetime(now.year, now.month, now.day, tzinfo=timezone.utc)
        return start, start + timedelta(days=1), f"Day {start.date()}"
    if season_type == "weekly":
        start_day = now - timedelta(days=now.weekday())
        start = datetime(start_day.year, start_day.month, start_day.day, tzinfo=timezone.utc)
        return start, start + timedelta(days=7), f"Week {start.isocalendar().year}-W{start.isocalendar().week:02d}"
    if season_type == "monthly":
        start = datetime(now.year, now.month, 1, tzinfo=timezone.utc)
        end = datetime(now.year + (1 if now.month == 12 else 0), 1 if now.month == 12 else now.month + 1, 1, tzinfo=timezone.utc)
        return start, end, f"Month {start.year}-{start.month:02d}"
    raise ValueError(f"unknown season type: {season_type}")
