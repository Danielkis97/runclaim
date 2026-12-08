import type { LeaderboardKind, LeaderboardResponse } from "../types/leaderboard";
import { authFetch } from "./authFetch";

export type LeaderboardScope = "global" | "friends";

export async function getLeaderboard(kind: LeaderboardKind, scope: LeaderboardScope = "global"): Promise<LeaderboardResponse> {
  const response = await authFetch(`/leaderboards/${kind}?scope=${scope}`);
  if (!response.ok) throw new Error("backend_request_failed");
  return (await response.json()) as LeaderboardResponse;
}
