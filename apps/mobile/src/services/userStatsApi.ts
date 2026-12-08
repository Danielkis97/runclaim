import type { UserStats } from "../types/userStats";
import { authFetch } from "./authFetch";

export async function getUserStats(): Promise<UserStats> {
  const response = await authFetch("/users/me/stats");
  if (!response.ok) throw new Error("backend_request_failed");
  return (await response.json()) as UserStats;
}
