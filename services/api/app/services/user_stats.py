from __future__ import annotations

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, LeaderboardEntryModel, ZoneCellModel
from app.services.leaderboards import get_rank
from app.services.persistent_ownership import effective_cell_status
from app.services.point_production import award_hold_production
from app.services.seasons import get_or_create_current_season


def user_stats(db: Session, user_id: str = "dev-user") -> dict:
    award_hold_production(db, user_id)
    weekly = get_or_create_current_season(db, "weekly")
    monthly = get_or_create_current_season(db, "monthly")
    weekly_entry = db.query(LeaderboardEntryModel).filter_by(user_id=user_id, season_id=weekly.id, leaderboard_type="overall").first()
    monthly_entry = db.query(LeaderboardEntryModel).filter_by(user_id=user_id, season_id=monthly.id, leaderboard_type="overall").first()
    cells = db.query(ZoneCellModel).filter(ZoneCellModel.owner_user_id == user_id).all()
    statuses = [effective_cell_status(cell)[0] for cell in cells]
    return {
        "user_id": user_id,
        "current_cells_held": len(cells),
        "protected_cells": statuses.count("protected"),
        "vulnerable_cells": statuses.count("vulnerable"),
        "decayed_cells": statuses.count("decayed"),
        "total_cells_captured": db.query(CaptureEventModel).filter(CaptureEventModel.user_id == user_id, CaptureEventModel.capture_type.in_(["neutral", "takeover"])).count(),
        "total_takeovers": db.query(CaptureEventModel).filter(CaptureEventModel.user_id == user_id, CaptureEventModel.capture_type == "takeover").count(),
        "total_distance_m": float(db.query(func.coalesce(func.sum(Activity.distance_m), 0)).filter(Activity.user_id == user_id).scalar() or 0),
        "activity_count": db.query(Activity).filter(Activity.user_id == user_id).count(),
        "weekly_points": weekly_entry.points_total if weekly_entry else 0,
        "monthly_points": monthly_entry.points_total if monthly_entry else 0,
        "current_weekly_rank": get_rank(db, user_id, weekly),
    }
