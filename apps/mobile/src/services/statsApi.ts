import { authFetch } from "./authFetch";

export type PersonalStats = {
  records: {
    longest_run_m: number;
    fastest_pace_sec_km: number | null;
    most_captures_in_week: number;
    group_co_captures?: number;
  };
  weekly_distance: Array<{ week_start: string; distance_m: number }>;
  active_weekdays: Record<string, number>;
  totals: { activities: number; distance_m: number; duration_seconds: number };
};

export async function getPersonalStats(): Promise<PersonalStats> {
  const response = await authFetch("/stats/personal");
  if (!response.ok) throw new Error(`personal_stats_failed_${response.status}`);
  return (await response.json()) as PersonalStats;
}

export type AchievementCategory =
  | "general"
  | "distance"
  | "streak"
  | "capture"
  | "touch"
  | "team"
  | "region"
  | "group"
  | "prestige";

export type AchievementProgress = {
  current: number;
  target: number;
};

export type Achievement = {
  key: string;
  title: string;
  description: string;
  tier: "bronze" | "silver" | "gold" | "legendary";
  category?: AchievementCategory;
  unlocked: boolean;
  progress?: AchievementProgress | null;
};

export type AchievementsResponse = {
  total: number;
  unlocked: number;
  items: Achievement[];
};

export async function getAchievements(): Promise<AchievementsResponse> {
  const response = await authFetch("/stats/achievements");
  if (!response.ok) throw new Error(`achievements_failed_${response.status}`);
  return (await response.json()) as AchievementsResponse;
}

export type Recap = {
  year: number;
  totals: {
    activities: number;
    distance_m: number;
    duration_seconds: number;
    captures: number;
    touch_captures: number;
    group_co_captures: number;
    distinct_regions: number;
  };
  longest_run: { distance_m: number; duration_seconds: number; started_at: string | null } | null;
  best_month: { key: string; distance_m: number } | null;
  heaviest_weekday: { key: string; count: number } | null;
  prestige: {
    season_award_count: number;
    season_champion_count: number;
    region_titles: { period_label: string; region_name: string }[];
    region_title_count: number;
  };
};

export async function getRecap(year?: number): Promise<Recap> {
  const path = year ? `/stats/recap?year=${year}` : "/stats/recap";
  const response = await authFetch(path);
  if (!response.ok) throw new Error(`recap_failed_${response.status}`);
  return (await response.json()) as Recap;
}

export type WeeklyRecap = {
  week_label: string;
  window_start: string;
  window_end: string;
  is_final: boolean;
  leaderboard_rank: number | null;
  captures: number;
  distance_m: number;
  run_count: number;
  bundesland: {
    region_code: string;
    name: string;
    rank: number | null;
    champion_region_code: string | null;
    champion_name: string | null;
  } | null;
  streak_days: number;
  active: boolean;
};

export async function getWeeklyRecap(week: "current" | "last" | string = "last"): Promise<WeeklyRecap> {
  const response = await authFetch(`/stats/weekly-recap?week=${encodeURIComponent(week)}`);
  if (!response.ok) throw new Error(`weekly_recap_failed_${response.status}`);
  return (await response.json()) as WeeklyRecap;
}

export type MonthlyRecap = {
  month_label: string;
  window_start: string;
  window_end: string;
  is_final: boolean;
  leaderboard_rank: number | null;
  captures: number;
  distance_m: number;
  run_count: number;
  bundesland: {
    region_code: string;
    name: string;
    rank: number | null;
    champion_region_code: string | null;
    champion_name: string | null;
  } | null;
  streak_days: number;
  active: boolean;
  prestige: Array<{
    leaderboard_type: "overall" | "walking" | "running";
    rank: number;
    tier: "champion" | "podium" | "top10";
    points_snapshot: number;
  }>;
  deltas: {
    rank_delta: number | null;
    distance_delta_m: number;
    distance_delta_pct: number | null;
    captures_delta: number;
  } | null;
};

export async function getMonthlyRecap(month: "current" | "last" | string = "last"): Promise<MonthlyRecap> {
  const response = await authFetch(`/stats/monthly-recap?month=${encodeURIComponent(month)}`);
  if (!response.ok) throw new Error(`monthly_recap_failed_${response.status}`);
  return (await response.json()) as MonthlyRecap;
}

export type SeasonAward = {
  season_id: number;
  season_name: string;
  leaderboard_type: "overall" | "walking" | "running";
  rank: number;
  tier: "champion" | "podium" | "top10";
  points_snapshot: number;
  created_at: string;
};

export type SeasonAwardsResponse = {
  awards: SeasonAward[];
  limit: number;
  offset: number;
};

export async function getSeasonAwards(limit = 50, offset = 0): Promise<SeasonAwardsResponse> {
  const response = await authFetch(`/stats/season-awards?limit=${limit}&offset=${offset}`);
  if (!response.ok) throw new Error(`season_awards_failed_${response.status}`);
  return (await response.json()) as SeasonAwardsResponse;
}

export type RegionAward = {
  period_label: string;
  period_start: string;
  region_code: string;
  region_name: string;
  rank: number;
  tier: "champion";
  score_snapshot: number;
  members_count: number;
  created_at: string;
};

export type RegionAwardsResponse = {
  awards: RegionAward[];
  limit: number;
  offset: number;
};

export async function getRegionAwards(limit = 50, offset = 0): Promise<RegionAwardsResponse> {
  const response = await authFetch(`/stats/region-awards?limit=${limit}&offset=${offset}`);
  if (!response.ok) throw new Error(`region_awards_failed_${response.status}`);
  return (await response.json()) as RegionAwardsResponse;
}
