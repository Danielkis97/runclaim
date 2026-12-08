export type UserStats = {
  user_id: string;
  current_cells_held: number;
  protected_cells: number;
  vulnerable_cells: number;
  decayed_cells: number;
  total_cells_captured: number;
  total_takeovers: number;
  total_distance_m: number;
  activity_count: number;
  weekly_points: number;
  monthly_points: number;
  current_weekly_rank: number | null;
};
