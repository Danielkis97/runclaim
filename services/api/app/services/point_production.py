from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.db.models import PointEventModel, ZoneCellModel
from app.services.leaderboards import rebuild_entries_for_user
from app.services.persistent_ownership import effective_cell_status
from app.services.seasons import current_seasons

MIN_PRODUCTION_SECONDS = 15 * 60
# Cap retro grants after job downtime or a long-held first production so that
# a single scoring run cannot award arbitrarily large point windfalls.
MAX_PRODUCTION_SECONDS = 24 * 60 * 60


def award_hold_production(db: Session, user_id: str, now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    seasons = current_seasons(db, now)
    total = 0
    cells = db.query(ZoneCellModel).filter(ZoneCellModel.owner_user_id == user_id).all()
    for cell in cells:
        prev_scored = cell.last_scored_at
        start = prev_scored or cell.captured_at
        if not start:
            continue
        if start.tzinfo is None:
            start = start.replace(tzinfo=timezone.utc)
        elapsed = (now - start).total_seconds()
        if elapsed < MIN_PRODUCTION_SECONDS:
            continue
        capped = elapsed > MAX_PRODUCTION_SECONDS
        scored_seconds = min(elapsed, MAX_PRODUCTION_SECONDS)
        _, multiplier = effective_cell_status(cell, now)
        rate_per_hour = cell.base_value * multiplier
        points = int((scored_seconds / 3600) * rate_per_hour)
        if points <= 0:
            # Not enough held time to mint a whole point yet. Do NOT advance
            # last_scored_at here: resetting the clock meant a cell held
            # 15-59 min (where int(<1) == 0) had its accumulation window wiped
            # on every leaderboard load, so the user could never cross the
            # 1-point threshold and earned nothing for sub-hour holds. Leaving
            # the clock untouched lets the held time keep accruing.
            continue
        # Advance the clock only by the time we actually paid out, carrying the
        # sub-point remainder forward so fractional held time isn't silently
        # dropped on every run. When the window was capped (job downtime / a
        # very long first hold) jump straight to now — the cap is meant to VOID
        # the excess backlog, not defer it into future runs.
        if capped or rate_per_hour <= 0:
            new_scored = now
        else:
            new_scored = start + timedelta(seconds=(points / rate_per_hour) * 3600)
        # Atomically claim this scoring window: advance last_scored_at ONLY if it
        # still equals the value we computed `points` from. Two concurrent
        # award_hold_production runs for the same user (e.g. two leaderboard
        # loads racing) would otherwise both read the same last_scored_at and
        # both mint points for the SAME held period. The conditional UPDATE lets
        # exactly one win; the loser matches 0 rows and skips the award. (On
        # SQLite the second writer re-evaluates the WHERE against committed
        # state; on Postgres the row write serializes the same way.)
        cond = ZoneCellModel.last_scored_at.is_(None) if prev_scored is None else (ZoneCellModel.last_scored_at == prev_scored)
        claimed = (
            db.query(ZoneCellModel)
            .filter(ZoneCellModel.h3_cell_id == cell.h3_cell_id, ZoneCellModel.owner_user_id == user_id, cond)
            .update({ZoneCellModel.last_scored_at: new_scored}, synchronize_session=False)
        )
        if not claimed:
            continue
        cell.last_scored_at = new_scored  # keep the in-memory object in sync
        for season in seasons:
            for board in ("overall",):
                db.add(PointEventModel(user_id=user_id, activity_id=None, h3_cell_id=cell.h3_cell_id, season_id=season.id, leaderboard_type=board, source="hold_production", points=points))
        total += points
    if total:
        rebuild_entries_for_user(db, user_id)
    db.flush()
    return total
