"""Monthly Recap — on-read compute + cron driver. No new tables. Mirrors
weekly_recap.py over a calendar-month window, adds the prestige block (from
SeasonAward snapshots) and a previous-month delta comparison.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, NotificationLog, PushToken, SeasonAward, SeasonModel, User
from app.services.fitness import streak
from app.services.leaderboards import get_rank
from app.services.push import send_to_user
from app.services.region_battle import (
    COUNTED_CAPTURE_TYPES,
    battle_entries,
    month_label,
    month_window,
)
from app.services.regions import region_name
from app.services.weekly_recap import _already_sent_recap

# Same canonical board order as season_settlement's prestige sort (review #9).
_BOARD_PRIORITY = {"overall": 0, "running": 1, "walking": 2}

_BOARD_LABEL = {"overall": "Gesamt", "running": "Laufen", "walking": "Gehen"}


def _month_metrics(db: Session, user: User, start: datetime, end: datetime, season: SeasonModel | None) -> dict:
    rank = get_rank(db, user.id, season, "overall") if season else None
    captures = (
        db.query(func.count(CaptureEventModel.id))
        .join(Activity, Activity.id == CaptureEventModel.activity_id)
        .filter(
            CaptureEventModel.user_id == user.id,
            CaptureEventModel.capture_type.in_(COUNTED_CAPTURE_TYPES),
            Activity.started_at >= start,
            Activity.started_at < end,
        )
        .scalar()
    ) or 0
    dist_row = (
        db.query(func.coalesce(func.sum(Activity.distance_m), 0.0), func.count(Activity.id))
        .filter(
            Activity.user_id == user.id,
            Activity.analysis_status != "error",
            Activity.started_at >= start,
            Activity.started_at < end,
        )
        .one()
    )
    return {
        "rank": rank,
        "captures": int(captures),
        "distance_m": float(dist_row[0] or 0.0),
        "run_count": int(dist_row[1] or 0),
    }


def compute_monthly_recap(db: Session, user: User, start: datetime, end: datetime, is_final: bool) -> dict:
    # Plain read-only query — do NOT create a ghost season on the read path (review finding).
    monthly_season = (
        db.query(SeasonModel)
        .filter(SeasonModel.type == "monthly", SeasonModel.starts_at == start)
        .first()
    )
    cur = _month_metrics(db, user, start, end, monthly_season)
    active = cur["run_count"] > 0

    bundesland = None
    if user.region_code:
        entries = battle_entries(db, start, end)
        mine = next((e for e in entries if e["region_code"] == user.region_code), None)
        champ = next((e for e in entries if e["rank"] == 1), None)
        bundesland = {
            "region_code": user.region_code,
            "name": region_name(user.region_code),
            "rank": mine["rank"] if mine else None,
            "champion_region_code": champ["region_code"] if champ else None,
            "champion_name": champ["name"] if champ else None,
        }

    last_day = (end - timedelta(days=1)).date()
    streak_days = int(streak(db, user.id, today=last_day).current_days)

    # Prestige: STRICTLY from SeasonAward snapshots (review #4), canonical order (review #9).
    prestige: list[dict] = []
    if monthly_season is not None:
        awards = db.query(SeasonAward).filter_by(user_id=user.id, season_id=monthly_season.id).all()
        awards.sort(key=lambda a: (a.rank, _BOARD_PRIORITY.get(a.leaderboard_type, 9)))
        prestige = [
            {"leaderboard_type": a.leaderboard_type, "rank": a.rank, "tier": a.tier, "points_snapshot": a.points_snapshot}
            for a in awards
        ]

    # Deltas vs the prior month (review #2/#3/#6).
    deltas = None
    prev_start, prev_end = month_window(start - timedelta(days=1), "current")
    prev_season = (
        db.query(SeasonModel)
        .filter(SeasonModel.type == "monthly", SeasonModel.starts_at == prev_start)
        .first()
    )
    prev = _month_metrics(db, user, prev_start, prev_end, prev_season)
    if prev["run_count"] > 0:  # only when the prior month had activity
        rank_delta = (prev["rank"] - cur["rank"]) if (prev["rank"] is not None and cur["rank"] is not None) else None
        distance_delta_m = cur["distance_m"] - prev["distance_m"]
        distance_delta_pct = round(distance_delta_m / prev["distance_m"] * 100, 1) if prev["distance_m"] >= 1000 else None
        deltas = {
            "rank_delta": rank_delta,                   # prev_rank - rank; positive = improved
            "distance_delta_m": distance_delta_m,
            "distance_delta_pct": distance_delta_pct,
            "captures_delta": cur["captures"] - prev["captures"],
        }

    return {
        "month_label": month_label(start),
        "window_start": start.isoformat(),
        "window_end": end.isoformat(),
        "is_final": is_final,
        "leaderboard_rank": cur["rank"],
        "captures": cur["captures"],
        "distance_m": cur["distance_m"],
        "run_count": cur["run_count"],
        "bundesland": bundesland,
        "streak_days": streak_days,
        "active": active,
        "prestige": prestige,
        "deltas": deltas,
    }


@dataclass(frozen=True)
class MonthlyRecapRunResult:
    users_examined: int
    active_users: int
    pushes_sent: int
    season_result_covered: int
    already_sent: int
    settlement_pending: bool = False


def _season_result_sent(db: Session, user_id: str, season_id: int) -> bool:
    key = f"{user_id}:season_result:{season_id}"
    return db.query(NotificationLog).filter(NotificationLog.dedup_key == key).first() is not None


def _monthly_recap_push_copy(recap: dict) -> tuple[str, str]:
    b = recap.get("bundesland")
    region_is_champ = bool(b and b.get("region_code") and b["region_code"] == b.get("champion_region_code"))
    if recap.get("leaderboard_rank") == 1:
        title = "🥇 Platz 1 im Monat!"
    elif region_is_champ:
        title = "🏆 Dein Bundesland hat den Monat geholt!"
    else:
        title = "Dein Monat bei RunClaim 🏁"
    parts: list[str] = []
    if recap.get("leaderboard_rank"):
        parts.append(f"#{recap['leaderboard_rank']} im Monats-Board")
    if recap.get("captures"):
        parts.append(f"{recap['captures']} Zellen")
    if recap.get("distance_m"):
        parts.append(f"{recap['distance_m'] / 1000:.1f} km".replace(".", ","))
    if recap.get("run_count"):
        parts.append(f"{recap['run_count']} Läufe")
    if recap.get("streak_days"):
        parts.append(f"Serie {recap['streak_days']} Tage")
    if b and b.get("rank") and not region_is_champ:
        parts.append(f"Bundesland #{b['rank']}")
    body = " · ".join(parts) if parts else "Schau dir deinen Monat an."
    return title, body


def run_monthly_recap(db: Session, now: datetime | None = None) -> MonthlyRecapRunResult:
    now = now or datetime.now(timezone.utc)
    start, end = month_window(now, "last")
    month_key = month_label(start)
    season = (
        db.query(SeasonModel)
        .filter(SeasonModel.type == "monthly", SeasonModel.starts_at == start)
        .first()
    )
    if season is None:  # no activity that month -> nothing to recap
        return MonthlyRecapRunResult(0, 0, 0, 0, 0, settlement_pending=False)
    if season.status != "settled":  # (review #1) settlement hasn't finished -> retry later
        return MonthlyRecapRunResult(0, 0, 0, 0, 0, settlement_pending=True)

    candidate_ids = {row[0] for row in db.query(PushToken.user_id).distinct().all()}
    users_examined = active_users = pushes_sent = season_result_covered = already_sent = 0
    for user_id in candidate_ids:
        users_examined += 1
        user = db.get(User, user_id)
        if user is None:
            continue
        dedup_key = f"{user_id}:monthly_recap:{month_key}"
        if _already_sent_recap(db, dedup_key):
            already_sent += 1
            continue
        recap = compute_monthly_recap(db, user, start, end, is_final=True)
        if not recap["active"]:
            continue
        active_users += 1
        if _season_result_sent(db, user_id, season.id):  # exactly-once: already reached
            season_result_covered += 1
            continue
        title, body = _monthly_recap_push_copy(recap)
        pushes_sent += send_to_user(
            db, user_id, title, body,
            data={"deeplink": "monthly_recap", "month": month_key},
            category="monthly_recap",
            dedup_key=dedup_key,
        )
    return MonthlyRecapRunResult(users_examined, active_users, pushes_sent, season_result_covered, already_sent, settlement_pending=False)
