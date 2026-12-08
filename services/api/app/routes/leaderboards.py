from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.leaderboards import leaderboard_response
from app.services.point_production import award_hold_production

router = APIRouter(prefix="/leaderboards", tags=["leaderboards"])


@router.get("/me")
def get_my_leaderboard(db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    award_hold_production(db, user.id)
    db.commit()
    return leaderboard_response(db, "weekly", user.id, 50, 0)


@router.get("/{kind}")
def get_leaderboard(
    kind: str,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    scope: str = Query("global", pattern="^(global|friends)$"),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> dict:
    if kind not in {"daily", "weekly", "monthly", "walking", "running"}:
        return {"leaderboard_type": kind, "season": None, "entries": [], "me": None, "scope": scope}
    award_hold_production(db, user.id)
    db.commit()
    return leaderboard_response(db, kind, user.id, limit, offset, friends_only=(scope == "friends"))
