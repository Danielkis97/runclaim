"""Bundesland-Champion prestige — monthly settlement of the per-capita region
battle into permanent RegionAward snapshots. Reads region_battle.battle_entries
(canonical scoring) over the calendar-month window; awards the champion region's
contributing members. No push (the Monthly Recap covers the touchpoint)."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, RegionAward, SeasonModel, User
from app.services.region_battle import (
    COUNTED_CAPTURE_TYPES,
    battle_entries,
    month_label,
    month_window_for_label,
)

logger = logging.getLogger(__name__)


def settle_region_month(db: Session, period_label: str) -> int:
    """Snapshot the month's champion region's contributing members into
    RegionAward rows. Per-user idempotent. Flushes; the caller commits."""
    start, end = month_window_for_label(period_label)
    entries = battle_entries(db, start, end)
    champ = next((e for e in entries if e["rank"] == 1), None)
    if champ is None:
        return 0
    region = champ["region_code"]
    contributor_ids = [
        row[0]
        for row in (
            db.query(User.id)
            .join(CaptureEventModel, CaptureEventModel.user_id == User.id)
            .join(Activity, Activity.id == CaptureEventModel.activity_id)
            .filter(
                User.region_code == region,
                CaptureEventModel.capture_type.in_(COUNTED_CAPTURE_TYPES),
                Activity.created_at >= start,
                Activity.created_at < end,
            )
            .distinct()
            .all()
        )
    ]
    written = 0
    for uid in contributor_ids:
        if db.query(RegionAward).filter_by(user_id=uid, period_label=period_label).first():
            continue
        db.add(RegionAward(
            user_id=uid, period_label=period_label, period_start=start,
            region_code=region, region_name=champ["name"], rank=1, tier="champion",
            score_snapshot=champ["score"], members_count=champ["active_members"],
        ))
        written += 1
    db.flush()
    return written


@dataclass(frozen=True)
class RegionSettlementRunResult:
    periods_processed: int
    awards_created: int
    champions: list[dict]


def run_region_settlement(
    db: Session,
    now: datetime | None = None,
    period_label: str | None = None,
    lookback_months: int = 6,
) -> RegionSettlementRunResult:
    """Catch-up: settle all closed monthly seasons within the lookback window (or
    an explicit period_label). Per-month idempotent; commits after each month."""
    now = now or datetime.now(timezone.utc)
    if period_label is not None:
        periods = [period_label]
    else:
        first_this = datetime(now.year, now.month, 1, tzinfo=timezone.utc)
        ym = first_this.year * 12 + (first_this.month - 1) - lookback_months
        cutoff = datetime(ym // 12, ym % 12 + 1, 1, tzinfo=timezone.utc)
        seasons = (
            db.query(SeasonModel)
            .filter(
                SeasonModel.type == "monthly",
                SeasonModel.ends_at <= now,
                SeasonModel.starts_at >= cutoff,
            )
            .order_by(SeasonModel.starts_at.asc())
            .all()
        )
        periods = [month_label(s.starts_at) for s in seasons]
    processed = 0
    awards = 0
    champions: list[dict] = []
    for p in periods:
        written = settle_region_month(db, p)  # per-user idempotent
        db.commit()                            # atomic per month
        award = db.query(RegionAward).filter(RegionAward.period_label == p).first()
        champions.append({
            "period_label": p,
            "region": award.region_code if award else None,
            "awards": written,
        })
        processed += 1
        awards += written
    logger.info("region-settlement: periods=%d awards=%d", processed, awards)
    return RegionSettlementRunResult(processed, awards, champions)


def list_region_awards_for_user(
    db: Session,
    user_id: str,
    limit: int = 50,
    offset: int = 0,
) -> list[dict]:
    """Return the user's RegionAward rows, newest period first."""
    rows = (
        db.query(RegionAward)
        .filter(RegionAward.user_id == user_id)
        .order_by(RegionAward.period_label.desc())
        .limit(limit)
        .offset(offset)
        .all()
    )
    return [
        {
            "period_label": a.period_label,
            "period_start": a.period_start.isoformat(),
            "region_code": a.region_code,
            "region_name": a.region_name,
            "rank": a.rank,
            "tier": a.tier,
            "score_snapshot": a.score_snapshot,
            "members_count": a.members_count,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]
