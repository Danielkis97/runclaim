export type LeaderboardKind = "daily" | "weekly" | "monthly" | "walking" | "running";

export type LeaderboardEntry = {
  rank: number;
  user_id: string;
  username: string;
  is_anonymous?: boolean;
  points_total: number;
  capture_points: number;
  hold_points: number;
  activity_points: number;
  cells_captured: number;
  cells_held_current: number;
  distance_m: number;
  activity_count: number;
};

export type LeaderboardResponse = {
  leaderboard_type: string;
  season: { id: string; name: string; type: string; starts_at: string; ends_at: string } | null;
  entries: LeaderboardEntry[];
  me: { rank: number; points_total: number } | null;
};
