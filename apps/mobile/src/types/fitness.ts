export type FitnessStreak = {
  current_days: number;
  longest_days: number;
  last_active: string | null;
  grace_used_month?: string | null;
  grace_available?: boolean;
};

export type FitnessWeeklyProgress = {
  week_start: string;
  distance_m: number;
  run_count: number;
  distance_goal_m: number | null;
  run_count_goal: number | null;
};

export type FitnessLifetime = {
  total_distance_m: number;
  total_duration_seconds: number;
  total_activities: number;
  fastest_pace_sec_per_km: number | null;
  longest_distance_m: number;
  longest_duration_seconds: number;
};

export type FitnessPersonalRecord = {
  label: string;
  distance_m: number;
  duration_seconds: number;
  pace_sec_per_km: number;
  activity_id: string;
  achieved_at: string | null;
};

export type FitnessOverview = {
  streak: FitnessStreak;
  weekly_progress: FitnessWeeklyProgress;
  lifetime: FitnessLifetime;
  personal_records: FitnessPersonalRecord[];
};

export type AchievementTier = "bronze" | "silver" | "gold" | "legendary";

export type Achievement = {
  key: string;
  title: string;
  description: string;
  tier: AchievementTier;
  unlocked: boolean;
};

export type HeatmapCell = {
  h3_cell_id: string;
  capture_count: number;
  total_points: number;
  latest_capture_at: string | null;
  intensity: number;
  boundary: Array<[number, number]>; // [lng, lat] pairs, same orientation as TerritoryCell
};

export type HeatmapResponse = {
  max_capture_count: number;
  items: HeatmapCell[];
};
