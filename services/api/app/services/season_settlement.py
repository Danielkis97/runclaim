from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.db.models import LeaderboardEntryModel, SeasonAward, SeasonModel
from app.services.push import send_to_user
from app.services.region_battle import month_label

logger = logging.getLogger(__name__)

_BOARDS = ("overall", "walking", "running")


def _tier(rank: int) -> str:
    if rank == 1:
        return "champion"
    if rank in (2, 3):
        return "podium"
    return "top10"


def settle_season(db: Session, season: SeasonModel) -> int:
    """Snapshot the closing season's top-10 per board into SeasonAward rows and
    mark the season settled. Idempotent. Does NOT commit (the caller commits)."""
    if season.status == "settled":
        return 0
    written = 0
    for board in _BOARDS:
        rows = (
            db.query(LeaderboardEntryModel)
            .filter(
                LeaderboardEntryModel.season_id == season.id,
                LeaderboardEntryModel.leaderboard_type == board,
                LeaderboardEntryModel.rank.isnot(None),
                LeaderboardEntryModel.rank <= 10,
            )
            .order_by(LeaderboardEntryModel.rank.asc())
            .all()
        )
        for row in rows:
            exists = (
                db.query(SeasonAward)
                .filter_by(user_id=row.user_id, season_id=season.id, leaderboard_type=board)
                .first()
            )
            if exists:
                continue
            db.add(SeasonAward(
                user_id=row.user_id,
                season_id=season.id,
                season_name=season.name,
                leaderboard_type=board,
                rank=row.rank,
                tier=_tier(row.rank),
                points_snapshot=row.points_total,
            ))
            written += 1
    db.flush()                 # (1) persist ALL awards first
    season.status = "settled"  # (2) flip only after awards are staged
    db.flush()                 # (3) persist the flip
    return written


@dataclass
class SeasonSettlementRunResult:
    seasons_settled: int = 0
    awards_created: int = 0
    awardees_pushed: int = 0


_BOARD_PRIORITY = {"overall": 0, "running": 1, "walking": 2}
_BOARD_LABEL = {"overall": "Gesamt", "running": "Laufen", "walking": "Gehen"}
_TIER_GLYPH = {"champion": "🥇", "podium": "🏅", "top10": "⭐"}


def _award_push_copy(awards: list[SeasonAward]) -> tuple[str, str]:
    ordered = sorted(awards, key=lambda a: (a.rank, _BOARD_PRIORITY.get(a.leaderboard_type, 9)))
    tiers = {a.tier for a in awards}
    if "champion" in tiers:
        title = "🥇 Monats-Champion!"
    elif "podium" in tiers:
        title = "🏆 Aufs Podium geschafft!"
    else:
        title = "⭐ Top 10 diese Season!"
    parts = [
        f"{_TIER_GLYPH.get(a.tier, '⭐')} {_BOARD_LABEL.get(a.leaderboard_type, a.leaderboard_type)} #{a.rank}"
        for a in ordered
    ]
    return title, " · ".join(parts)


def list_awards_for_user(db: Session, user_id: str, limit: int = 50, offset: int = 0) -> list[dict]:
    """Return the caller's season awards newest-season-first, serialised as dicts."""
    rows = (
        db.query(SeasonAward)
        .filter(SeasonAward.user_id == user_id)
        .order_by(SeasonAward.season_id.desc(), SeasonAward.leaderboard_type.asc(), SeasonAward.rank.asc())
        .limit(limit)
        .offset(offset)
        .all()
    )
    return [
        {
            "season_id": a.season_id,
            "season_name": a.season_name,
            "leaderboard_type": a.leaderboard_type,
            "rank": a.rank,
            "tier": a.tier,
            "points_snapshot": a.points_snapshot,
            "created_at": a.created_at.isoformat(),
        }
        for a in rows
    ]


def run_season_settlement(db: Session, now: datetime | None = None) -> SeasonSettlementRunResult:
    """Settle every closed unsettled monthly season: snapshot awards, commit
    atomically, then best-effort push each awardee one aggregated notification."""
    now = now or datetime.now(timezone.utc)
    t0 = time.monotonic()
    result = SeasonSettlementRunResult()
    closed = (
        db.query(SeasonModel)
        .filter(
            SeasonModel.type == "monthly",
            SeasonModel.ends_at <= now,
            SeasonModel.status != "settled",
        )
        .order_by(SeasonModel.starts_at.asc())
        .all()
    )
    if len(closed) > 1:
        logger.warning("season-settlement catch-up: %d unsettled closed months", len(closed))
    for season in closed:
        written = settle_season(db, season)
        db.commit()  # awards + status durable & atomic, BEFORE best-effort pushes
        result.seasons_settled += 1
        result.awards_created += written
        awards = db.query(SeasonAward).filter(SeasonAward.season_id == season.id).all()
        by_user: dict[str, list[SeasonAward]] = {}
        for a in awards:
            by_user.setdefault(a.user_id, []).append(a)
        for user_id, user_awards in by_user.items():
            title, body = _award_push_copy(user_awards)
            sent = send_to_user(
                db, user_id, title, body,
                data={"deeplink": "monthly_recap", "month": month_label(season.starts_at), "season_id": season.id},
                category="season_result",
                dedup_key=f"{user_id}:season_result:{season.id}",
            )
            result.awardees_pushed += 1 if sent > 0 else 0
    logger.info(
        "season-settlement: seasons=%d awards=%d pushed=%d elapsed=%.2fs",
        result.seasons_settled, result.awards_created, result.awardees_pushed,
        time.monotonic() - t0,
    )
    return result
