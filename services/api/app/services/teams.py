"""Team-colour assignment + cooldown enforcement.

Users pick one team_color (orange / teal / violet / yellow) at onboarding.
Changing it is rate-limited to once every 7 days so the team-leaderboard
isn't gameable by hopping colours after every weekend.

Runs count for *all* leaderboards (Solo / Team / Bundesland) simultaneously
— the team membership is derived from the User row at query time, so we
don't need to denormalise it onto the Activity table.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.db.models import User, now_utc

TEAM_COLORS: set[str] = {"orange", "teal", "violet", "yellow"}
COOLDOWN = timedelta(days=7)


def validate_team_color(value: str) -> str:
    normalised = (value or "").strip().lower()
    if normalised not in TEAM_COLORS:
        raise HTTPException(status_code=400, detail="invalid_team_color")
    return normalised


def assign_team_color(user: User, new_color: str) -> None:
    """Sets a fresh team colour or rejects with 429 if the cooldown is not up."""
    normalised = validate_team_color(new_color)
    if user.team_color == normalised:
        return
    if user.team_color is not None and user.team_color_changed_at is not None:
        elapsed = _utc(now_utc()) - _utc(user.team_color_changed_at)
        if elapsed < COOLDOWN:
            seconds_left = int((COOLDOWN - elapsed).total_seconds())
            raise HTTPException(
                status_code=429,
                detail={
                    "error": "team_color_cooldown",
                    "seconds_remaining": seconds_left,
                    "next_change_after": (user.team_color_changed_at + COOLDOWN).isoformat(),
                },
            )
    user.team_color = normalised
    user.team_color_changed_at = now_utc()


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
