"""Send a weekly-summary push to every active user.

Run on a scheduler every Sunday evening (~19:00 local). Builds the
notification body from the user's last 7 days of activity:
- total km
- run count
- streak day
- captured cells (capture_events count this week)
- weekly leaderboard points

Users with no activity in the last 7 days are skipped — sending "0 km this
week" would be discouraging rather than informative.

Pushes only fire when the user has at least one registered PushToken.

CLI:
    python -m app.tools.weekly_summary                 # send now
    python -m app.tools.weekly_summary --dry-run        # show what we'd send
"""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, PushToken, User
from app.db.session import SessionLocal
from app.services.fitness import streak as compute_streak
from app.services.push import send_to_user


def build_summary_body(db: Session, user: User, now: datetime) -> dict | None:
    week_ago = now - timedelta(days=7)
    activities = (
        db.query(Activity)
        .filter(
            Activity.user_id == user.id,
            Activity.analysis_status != "error",
            Activity.started_at >= week_ago,
        )
        .all()
    )
    if not activities:
        return None
    total_km = sum(a.distance_m or 0 for a in activities) / 1000.0
    run_count = len(activities)
    captures = (
        db.query(func.count(CaptureEventModel.id))
        .filter(CaptureEventModel.user_id == user.id, CaptureEventModel.created_at >= week_ago)
        .scalar()
        or 0
    )
    streak_summary = compute_streak(db, user.id)
    return {
        "total_km": total_km,
        "run_count": run_count,
        "captures": int(captures),
        "streak_days": streak_summary.current_days,
    }


def send_all(dry_run: bool = False) -> dict:
    now = datetime.now(timezone.utc)
    sent = 0
    skipped_no_activity = 0
    skipped_no_token = 0
    with SessionLocal() as db:
        users = db.query(User).all()
        for user in users:
            summary = build_summary_body(db, user, now)
            if summary is None:
                skipped_no_activity += 1
                continue
            has_token = db.query(PushToken).filter(PushToken.user_id == user.id).first() is not None
            if not has_token:
                skipped_no_token += 1
                continue
            title = f"🏃 Deine Woche: {summary['total_km']:.1f} km"
            parts = [f"{summary['run_count']} Läufe"]
            if summary["captures"] > 0:
                parts.append(f"{summary['captures']} Captures")
            if summary["streak_days"] > 1:
                parts.append(f"{summary['streak_days']}d Streak 🔥")
            body = " · ".join(parts)
            if dry_run:
                print(f"[dry] {user.email}: {title} | {body}")
            else:
                try:
                    send_to_user(
                        db,
                        user_id=user.id,
                        title=title,
                        body=body,
                        category="weekly_summary",
                        data=summary,
                    )
                    sent += 1
                except Exception as exc:
                    print(f"[weekly_summary] {user.email} send failed: {exc}")
    return {
        "sent": sent,
        "skipped_no_activity": skipped_no_activity,
        "skipped_no_token": skipped_no_token,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Send weekly summary push.")
    parser.add_argument("--dry-run", action="store_true", help="print messages without sending")
    args = parser.parse_args()
    result = send_all(dry_run=args.dry_run)
    print(
        f"weekly_summary: sent={result['sent']} "
        f"skipped_no_activity={result['skipped_no_activity']} "
        f"skipped_no_token={result['skipped_no_token']}"
    )


if __name__ == "__main__":
    main()
