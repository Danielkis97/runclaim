import { authFetch } from "./authFetch";

export type TeamColor = "orange" | "teal" | "violet" | "yellow";

export const TEAM_COLORS: TeamColor[] = ["orange", "teal", "violet", "yellow"];

export type TeamEntry = {
  rank: number;
  team_color: TeamColor;
  distance_km: number;
  activities: number;
  members: number;
  captures: number;
  cells_per_km: number;
};

export type TeamLeaderboard = {
  period: "week" | "month" | "all";
  entries: TeamEntry[];
  me_color: TeamColor | null;
  me: TeamEntry | null;
};

export async function getTeamLeaderboard(
  period: "week" | "month" | "all" = "week",
): Promise<TeamLeaderboard> {
  const response = await authFetch(`/teams/leaderboard?period=${period}`);
  if (!response.ok) throw new Error(`team_leaderboard_failed_${response.status}`);
  return (await response.json()) as TeamLeaderboard;
}

export type TeamChallengeEntry = {
  id: number;
  team_color: TeamColor;
  metric: "captures" | "distance_m";
  metric_label: string;
  target: number;
  progress: number;
  completed: boolean;
  percent: number;
};

export type TeamChallenges = {
  period_start: string | null;
  period_end: string | null;
  me_color: TeamColor | null;
  entries: TeamChallengeEntry[];
};

export async function getTeamChallenges(): Promise<TeamChallenges> {
  const response = await authFetch("/teams/challenges");
  if (!response.ok) throw new Error(`team_challenges_failed_${response.status}`);
  return (await response.json()) as TeamChallenges;
}
