import type { ActivityType } from "./activity";

export type AnalysisStatus = "valid_capture" | "valid_activity_no_capture" | "invalid_for_capture" | "error";
export type AntiCheatLabel = "verified" | "valid" | "reduced" | "not_eligible";

export type UnlockedAchievement = {
  key: string;
  title: string;
  description: string;
  tier: "bronze" | "silver" | "gold" | "legendary";
  category: string;
};

export type AnalysisResponse = {
  activity_id: string;
  analysis_status: AnalysisStatus;
  activity_type: ActivityType;
  backend_metrics: {
    distance_m: number;
    duration_seconds: number;
    moving_duration_seconds: number;
    avg_speed_kmh: number;
    max_speed_kmh: number;
    avg_pace_sec_km: number;
    pause_ratio: number;
    gps_quality_score: number;
  };
  anti_cheat: {
    score: number;
    label: AntiCheatLabel;
    is_capture_eligible: boolean;
    public_message: string;
  };
  zone: {
    detected: boolean;
    is_valid: boolean;
    area_m2: number | null;
    perimeter_m: number | null;
    h3_resolution: number | null;
    cell_count: number;
    claim_integrity: number;
    invalid_reason: string | null;
  };
  capture: {
    captured_cells: number;
    neutral_cells: number;
    takeover_cells: number;
    refreshed_cells: number;
    protected_cells_blocked: number;
    private_cells: number;
  };
  scoring: {
    capture_score: number;
    instant_points: number;
    production_preview_per_hour: number;
    decay_multiplier_now: number;
  };
  leaderboard: {
    weekly_rank_before: number | null;
    weekly_rank_after: number | null;
    weekly_points_added: number;
    monthly_rank_before: number | null;
    monthly_rank_after: number | null;
    monthly_points_added: number;
  };
  debug: {
    warnings: string[];
  };
  // Badges that flipped locked → unlocked because of this run. Optional so
  // older backend responses / the error path degrade gracefully.
  unlocked_achievements?: UnlockedAchievement[];
};
