from __future__ import annotations

from math import sqrt

from app.core.types import ActivityType

ACTIVITY_FACTORS = {
    ActivityType.WALK: 0.85,
    ActivityType.POWER_WALK: 0.90,
    ActivityType.JOG: 1.00,
    ActivityType.RUN: 1.05,
    ActivityType.VERIFIED_RUN: 1.10,
    # walk-with-touch-capture stays close to walk's factor; the global
    # TOUCH_CAPTURE_SCORE_MULTIPLIER (0.5x) is what makes the mode less
    # rewarding than loop mode.
    ActivityType.WALK_CAPTURE: 0.85,
}


def capture_score(
    area_m2: float,
    activity_type: ActivityType,
    effort_modifier: float,
    claim_integrity: float,
    anti_cheat_score: int,
) -> float:
    if anti_cheat_score < 70 or claim_integrity <= 0:
        return 0.0
    effort = max(0.8, min(1.15, effort_modifier))
    return sqrt(area_m2) * ACTIVITY_FACTORS[activity_type] * effort * claim_integrity * (anti_cheat_score / 100)


def production_multiplier(hours_since_capture: float) -> float:
    if hours_since_capture < 12:
        return 1.0
    if hours_since_capture >= 96:
        return 0.60
    return max(0.60, 0.80 - (0.20 / 84) * (hours_since_capture - 12))


def capped_bonus_multiplier(*bonuses: float) -> float:
    return min(1.30, 1.0 + sum(max(0.0, b) for b in bonuses))
