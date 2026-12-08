"""Delete GPS points older than each user's gps_retention_days setting.

Run this from cron / a periodic worker:

    python -m app.tools.prune_gps                  # actually delete
    python -m app.tools.prune_gps --dry-run        # just count

Activities and computed summaries are left intact — only the raw lat/lng/
timestamp rows are removed. Users that opt out (gps_retention_days NULL or
zero) keep everything until they delete their account.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.db.models import Activity, GpsPointModel, User
from app.db.session import SessionLocal


def prune(dry_run: bool = False) -> dict:
    summary: dict = {"users_processed": 0, "points_deleted": 0, "users_opted_out": 0}
    with SessionLocal() as db:
        users = db.execute(select(User)).scalars().all()
        for user in users:
            days = user.gps_retention_days
            if not days:
                summary["users_opted_out"] += 1
                continue
            cutoff = datetime.now(timezone.utc) - timedelta(days=days)
            activity_ids = [
                row[0]
                for row in db.execute(select(Activity.id).where(Activity.user_id == user.id)).all()
            ]
            if not activity_ids:
                continue
            query = db.query(GpsPointModel).filter(
                GpsPointModel.activity_id.in_(activity_ids),
                GpsPointModel.timestamp < cutoff,
            )
            count = query.count()
            if count > 0 and not dry_run:
                query.delete(synchronize_session=False)
                db.commit()
            summary["points_deleted"] += count
            summary["users_processed"] += 1
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Prune GPS points beyond retention window.")
    parser.add_argument("--dry-run", action="store_true", help="count without deleting")
    args = parser.parse_args()
    result = prune(dry_run=args.dry_run)
    mode = "would delete" if args.dry_run else "deleted"
    print(
        f"{mode} {result['points_deleted']} points across {result['users_processed']} users "
        f"({result['users_opted_out']} opted out)"
    )


if __name__ == "__main__":
    main()
