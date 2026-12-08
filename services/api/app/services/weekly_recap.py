"""Weekly Season Recap — on-read compute + cron driver. No new tables.

compute_weekly_recap assembles a user's week from existing systems (weekly
season rank, capture/activity windows, region battle, streak). The recap's own
capture/activity queries window on Activity.started_at (run-time); the Bundesland
sub-result reuses region_battle.battle_entries as-is.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, NotificationLog, PushToken, User
from app.services.fitness import streak
from app.services.leaderboards import get_rank
from app.services.push import send_to_user
from app.services.region_battle import COUNTED_CAPTURE_TYPES, battle_entries, iso_week_label, iso_week_window
from app.services.regions import region_name
from app.services.seasons import get_or_create_current_season


def compute_weekly_recap(db: Session, user: User, start: datetime, end: datetime, is_final: bool) -> dict:
    weekly_season = get_or_create_current_season(db, "weekly", start)
    leaderboard_rank = get_rank(db, user.id, weekly_season, "overall")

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
    distance_m = float(dist_row[0] or 0.0)
    run_count = int(dist_row[1] or 0)
    # active: existence of a non-error activity in the window (decoupled from run_count).
    active = run_count > 0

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

    last_day = (end - timedelta(days=1)).date()  # the recapped week's Sunday
    streak_days = int(streak(db, user.id, today=last_day).current_days)

    return {
        "week_label": iso_week_label(start),
        "window_start": start.isoformat(),
        "window_end": end.isoformat(),
        "is_final": is_final,
        "leaderboard_rank": leaderboard_rank,
        "captures": int(captures),
        "distance_m": distance_m,
        "run_count": run_count,
        "bundesland": bundesland,
        "streak_days": streak_days,
        "active": active,
    }


@dataclass(frozen=True)
class WeeklyRecapRunResult:
    users_examined: int
    active_users: int
    pushes_sent: int
    already_sent: int


def _already_sent_recap(db: Session, dedup_key: str) -> bool:
    # SELECT-only shortcut for the common repeated-cron case. The real exactly-once
    # guard is the atomic INSERT under uq_notification_log_dedup inside send_to_user
    # (returns 0 on the losing race) — this pre-check just avoids wasted compute.
    return db.query(NotificationLog).filter(NotificationLog.dedup_key == dedup_key).first() is not None


def _recap_push_copy(recap: dict) -> tuple[str, str]:
    b = recap.get("bundesland")
    region_is_champ = bool(b and b.get("region_code") and b["region_code"] == b.get("champion_region_code"))
    if recap.get("leaderboard_rank") == 1:
        title = "🥇 Platz 1 diese Woche!"
    elif region_is_champ:
        title = "🏆 Dein Bundesland hat die Woche geholt!"
    else:
        title = "Deine Woche bei RunClaim 🏁"
    parts: list[str] = []
    if recap.get("leaderboard_rank"):
        parts.append(f"#{recap['leaderboard_rank']} im Wochen-Board")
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
    body = " · ".join(parts) if parts else "Schau dir deine Woche an."
    return title, body


def run_weekly_recap(db: Session, now: datetime | None = None) -> WeeklyRecapRunResult:
    now = now or datetime.now(timezone.utc)
    start, end = iso_week_window(now, "last")
    week_key = iso_week_label(start)
    candidate_ids = {row[0] for row in db.query(PushToken.user_id).distinct().all()}
    users_examined = active_users = pushes_sent = already_sent = 0
    for user_id in candidate_ids:
        users_examined += 1
        user = db.get(User, user_id)
        if user is None:
            continue
        dedup_key = f"{user_id}:weekly_recap:{week_key}"
        if _already_sent_recap(db, dedup_key):
            already_sent += 1
            continue
        recap = compute_weekly_recap(db, user, start, end, is_final=True)
        if not recap["active"]:
            continue
        active_users += 1
        title, body = _recap_push_copy(recap)
        pushes_sent += send_to_user(
            db, user_id, title, body,
            data={"deeplink": "weekly_recap", "week": week_key},
            category="weekly_recap",
            dedup_key=dedup_key,
        )
    return WeeklyRecapRunResult(users_examined, active_users, pushes_sent, already_sent)
