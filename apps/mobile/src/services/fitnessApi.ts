import type { Achievement, FitnessOverview, HeatmapResponse } from "../types/fitness";
import { authFetch } from "./authFetch";

export async function getFitnessOverview(): Promise<FitnessOverview> {
  const response = await authFetch("/fitness/me");
  if (!response.ok) throw new Error(`fitness_overview_failed_${response.status}`);
  return (await response.json()) as FitnessOverview;
}

export type LifetimeYear = {
  year: number;
  distance_m: number;
  duration_seconds: number;
  activities: number;
  captures: number;
};

export type LifetimeDetail = {
  total_distance_m: number;
  total_duration_seconds: number;
  total_activities: number;
  total_captures: number;
  first_run_at: string | null;
  years: LifetimeYear[];
  best: {
    longest_distance_m: number;
    longest_duration_seconds: number;
    fastest_pace_sec_km: number | null;
    most_active_year: number | null;
    most_active_year_count: number;
  };
};

export async function getLifetimeDetail(): Promise<LifetimeDetail> {
  const response = await authFetch("/fitness/me/lifetime");
  if (!response.ok) throw new Error(`lifetime_failed_${response.status}`);
  return (await response.json()) as LifetimeDetail;
}

export type Trophy = {
  kind: "achievement" | "milestone" | "team_win" | "challenge_win";
  key: string;
  title: string;
  subtitle: string;
  tier: "bronze" | "silver" | "gold" | "legendary";
  earned_at: string | null;
};

export async function getTrophies(): Promise<Trophy[]> {
  const response = await authFetch("/fitness/me/trophies");
  if (!response.ok) throw new Error(`trophies_failed_${response.status}`);
  const body = (await response.json()) as { items: Trophy[] };
  return body.items;
}

export async function getAchievements(): Promise<Achievement[]> {
  const response = await authFetch("/fitness/me/achievements");
  if (!response.ok) throw new Error(`achievements_failed_${response.status}`);
  const body = (await response.json()) as { items: Achievement[] };
  return body.items;
}

export async function getHeatmap(limit = 50): Promise<HeatmapResponse> {
  const response = await authFetch(`/fitness/me/heatmap?limit=${limit}`);
  if (!response.ok) throw new Error(`heatmap_failed_${response.status}`);
  return (await response.json()) as HeatmapResponse;
}

export type Split = {
  km: number;
  duration_seconds: number;
  pace_sec_per_km: number;
  partial_m?: number;
};

export async function getActivitySplits(activityId: string): Promise<Split[]> {
  const response = await authFetch(`/fitness/activities/${encodeURIComponent(activityId)}/splits`);
  if (!response.ok) throw new Error(`splits_failed_${response.status}`);
  const body = (await response.json()) as { splits: Split[] };
  return body.splits;
}

export async function getActivityNewRecords(activityId: string): Promise<string[]> {
  const response = await authFetch(`/fitness/activities/${encodeURIComponent(activityId)}/new-records`);
  if (!response.ok) throw new Error(`new_records_failed_${response.status}`);
  const body = (await response.json()) as { new_records: string[] };
  return body.new_records;
}

export async function getActivityCalories(activityId: string): Promise<{ kcal: number; weight_kg: number | null }> {
  const response = await authFetch(`/fitness/activities/${encodeURIComponent(activityId)}/calories`);
  if (!response.ok) throw new Error(`calories_failed_${response.status}`);
  const body = (await response.json()) as { kcal: number; weight_kg: number | null };
  return body;
}
