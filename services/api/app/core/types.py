from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum


class ActivityType(StrEnum):
    WALK = "walk"
    POWER_WALK = "power_walk"
    JOG = "jog"
    RUN = "run"
    VERIFIED_RUN = "verified_run"
    # Walk-mode with touch-capture: cells you physically pass through with
    # a sustained dwell get claimed. No loop required. Lower score multiplier
    # vs loop captures; cooldown on re-claiming your own cells.
    WALK_CAPTURE = "walk_capture"


class CellStatus(StrEnum):
    NEUTRAL = "neutral"
    PROTECTED = "protected"
    VULNERABLE = "vulnerable"
    DECAYED = "decayed"


@dataclass(frozen=True)
class GpsPoint:
    lat: float
    lng: float
    timestamp: datetime
    accuracy_m: float = 10.0
    altitude_m: float | None = None
    speed_mps: float | None = None
    heading: float | None = None
    provider: str | None = None
    is_outlier: bool = False


@dataclass(frozen=True)
class CleanedRoute:
    points: list[GpsPoint]
    removed_outliers: int
    distance_m: float
    duration_seconds: int
    moving_duration_seconds: int
    avg_speed_kmh: float
    max_speed_kmh: float
    pause_ratio: float
    gps_quality_score: float


@dataclass(frozen=True)
class DetectedZone:
    polygon_lng_lat: list[tuple[float, float]]
    area_m2: float
    perimeter_m: float
    claim_integrity: float
    is_valid: bool
    invalid_reason: str | None = None
