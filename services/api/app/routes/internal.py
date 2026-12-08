"""Internal endpoints invoked by cron / k8s jobs / scheduled tasks.

Gated by a shared secret in the `X-Internal-Token` header — the same token
the cron job carries. No JWT user context here; these endpoints act
server-wide. If `INTERNAL_API_TOKEN` is not set in the environment the
endpoints refuse all requests (fail-closed). In tests we set the env var
and pass the matching header.
"""

from __future__ import annotations

import os

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.comeback import run_comeback_nudges
from app.services.monthly_recap import run_monthly_recap
from app.services.region_settlement import run_region_settlement
from app.services.reminders import run_reminders
from app.services.season_settlement import run_season_settlement
from app.services.weekly_recap import run_weekly_recap

router = APIRouter(prefix="/internal", tags=["internal"])


def _require_internal_token(x_internal_token: str | None = Header(default=None)) -> None:
    expected = os.getenv("INTERNAL_API_TOKEN", "")
    if not expected:
        raise HTTPException(status_code=503, detail="internal_disabled")
    if not x_internal_token or x_internal_token != expected:
        raise HTTPException(status_code=403, detail="invalid_token")


@router.post("/run-weekly-recap")
def trigger_weekly_recap(
    _gate: None = Depends(_require_internal_token),
    db: Session = Depends(get_db),
) -> dict:
    r = run_weekly_recap(db)
    return {
        "users_examined": r.users_examined,
        "active_users": r.active_users,
        "pushes_sent": r.pushes_sent,
        "already_sent": r.already_sent,
    }


@router.post("/run-season-settlement")
def trigger_season_settlement(
    _gate: None = Depends(_require_internal_token),
    db: Session = Depends(get_db),
) -> dict:
    r = run_season_settlement(db)
    return {
        "seasons_settled": r.seasons_settled,
        "awards_created": r.awards_created,
        "awardees_pushed": r.awardees_pushed,
    }


@router.post("/run-monthly-recap")
def trigger_monthly_recap(
    _gate: None = Depends(_require_internal_token),
    db: Session = Depends(get_db),
) -> dict:
    r = run_monthly_recap(db)
    return {
        "users_examined": r.users_examined,
        "active_users": r.active_users,
        "pushes_sent": r.pushes_sent,
        "season_result_covered": r.season_result_covered,
        "already_sent": r.already_sent,
        "settlement_pending": r.settlement_pending,
    }


@router.post("/run-region-settlement")
def trigger_region_settlement(
    _gate: None = Depends(_require_internal_token),
    db: Session = Depends(get_db),
    period: str | None = Query(default=None, description="Explicit period label (YYYY-MM) for re-run / catch-up of a specific month."),
) -> dict:
    r = run_region_settlement(db, period_label=period)
    return {
        "periods_processed": r.periods_processed,
        "awards_created": r.awards_created,
        "champions": r.champions,
    }


@router.post("/run-reminders")
def trigger_reminders(
    _gate: None = Depends(_require_internal_token),
    db: Session = Depends(get_db),
) -> dict:
    result = run_reminders(db)
    return {
        "streak_pushes": result.streak_pushes,
        "goal_pushes": result.goal_pushes,
        "plan_pushes": result.plan_pushes,
        "candidates_seen": result.candidates_seen,
    }


@router.post("/run-comeback-nudges")
def trigger_comeback_nudges(
    _gate: None = Depends(_require_internal_token),
    db: Session = Depends(get_db),
) -> dict:
    r = run_comeback_nudges(db)
    return {
        "candidates_seen": r.candidates_seen,
        "lapsed_users": r.lapsed_users,
        "pushes_sent": r.pushes_sent,
        "already_nudged": r.already_nudged,
        "muted_users": r.muted_users,
    }
