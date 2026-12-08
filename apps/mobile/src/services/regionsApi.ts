import { authFetch } from "./authFetch";

export type RegionEntry = {
  rank: number;
  region_code: string;
  name: string;
  distance_km: number;
  activities: number;
  runners: number;
  captures: number;
  cells_per_km: number;
};

export type RegionalLeaderboard = {
  period: "week" | "month" | "all";
  entries: RegionEntry[];
  me_region: string | null;
  me: RegionEntry | null;
};

export async function getRegionalLeaderboard(
  period: "week" | "month" | "all" = "week",
): Promise<RegionalLeaderboard> {
  const response = await authFetch(`/regions/leaderboard?period=${period}`);
  if (!response.ok) throw new Error(`regions_leaderboard_failed_${response.status}`);
  return (await response.json()) as RegionalLeaderboard;
}

export type BattleEntry = {
  rank: number | null;
  region_code: string;
  name: string;
  score: number;
  total_captures: number;
  active_members: number;
  qualified: boolean;
};

export type MyRegion = BattleEntry & { gap_to_first: number | null };

export type RegionTopContributor = { rank: number; user_id: string; display_name: string; captures: number; is_anonymous: boolean };

export type BundeslandBattle = {
  week: "current" | "last";
  window_start: string;
  window_end: string;
  champion: { region_code: string; name: string; score: number } | null;
  entries: BattleEntry[];
  my_region: MyRegion | null;
  my_region_code: string | null;
  my_contribution: { captures: number; rank_in_region: number | null; region_active_count: number } | null;
  my_region_top: RegionTopContributor[];
};

export async function getBundeslandBattle(week: "current" | "last" = "current"): Promise<BundeslandBattle> {
  const response = await authFetch(`/regions/battle?week=${week}`);
  if (!response.ok) throw new Error(`regions_battle_failed_${response.status}`);
  return (await response.json()) as BundeslandBattle;
}

export async function changeHomeRegion(regionCode: string): Promise<void> {
  // region_code "" clears (opts out). A 429 carries { detail: { error, seconds_remaining, next_change_after } }.
  const response = await authFetch("/auth/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ region_code: regionCode }),
  });
  if (!response.ok) {
    let detail: any = undefined;
    try { detail = (await response.json())?.detail; } catch { /* ignore */ }
    const code = typeof detail === "object" && detail?.error ? detail.error : (detail || `region_change_failed_${response.status}`);
    throw new Error(typeof code === "string" ? code : "region_change_failed");
  }
}
