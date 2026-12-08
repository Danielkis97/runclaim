from __future__ import annotations

from typing import Literal

from pydantic import BaseModel

from app.core.types import ActivityType


class BackendMetrics(BaseModel):
    distance_m: float
    duration_seconds: int
    moving_duration_seconds: int
    avg_speed_kmh: float
    max_speed_kmh: float
    avg_pace_sec_km: int
    pause_ratio: float
    gps_quality_score: float


class AntiCheatSummary(BaseModel):
    score: int
    label: Literal["verified", "valid", "reduced", "not_eligible"]
    is_capture_eligible: bool
    public_message: str


class ZoneSummary(BaseModel):
    detected: bool
    is_valid: bool
    area_m2: float | None
    perimeter_m: float | None
    h3_resolution: int | None
    cell_count: int
    claim_integrity: float
    invalid_reason: str | None


class CaptureSummary(BaseModel):
    captured_cells: int
    neutral_cells: int
    takeover_cells: int
    refreshed_cells: int
    protected_cells_blocked: int
    private_cells: int


class ScoringSummary(BaseModel):
    capture_score: float
    instant_points: int
    production_preview_per_hour: float
    decay_multiplier_now: float


class DebugSummary(BaseModel):
    warnings: list[str]


class LeaderboardMovement(BaseModel):
    weekly_rank_before: int | None = None
    weekly_rank_after: int | None = None
    weekly_points_added: int = 0
    monthly_rank_before: int | None = None
    monthly_rank_after: int | None = None
    monthly_points_added: int = 0


class UnlockedAchievement(BaseModel):
    key: str
    title: str
    description: str
    tier: str
    category: str


class AnalysisResponse(BaseModel):
    activity_id: str
    analysis_status: Literal["valid_capture", "valid_activity_no_capture", "invalid_for_capture", "error"]
    activity_type: ActivityType
    backend_metrics: BackendMetrics
    anti_cheat: AntiCheatSummary
    zone: ZoneSummary
    capture: CaptureSummary
    scoring: ScoringSummary
    leaderboard: LeaderboardMovement
    debug: DebugSummary
    # Achievements that flipped locked → unlocked because of THIS activity.
    # Drives the cinematic AchievementUnlockModal on the post-run summary.
    unlocked_achievements: list[UnlockedAchievement] = []
