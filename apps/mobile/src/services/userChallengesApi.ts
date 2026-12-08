import { authFetch } from "./authFetch";

export type UserChallengeMetric = "distance_m" | "captures" | "activities" | "streak_days";

export type UserChallengeMember = {
  user_id: string;
  username: string;
  joined_at: string;
  current: number;
  completed: boolean;
};

export type UserChallenge = {
  id: number;
  title: string;
  metric: UserChallengeMetric;
  target: number;
  starts_at: string;
  ends_at: string;
  creator_id: string;
  created_at: string;
  members?: UserChallengeMember[];
};

export type CreateUserChallengeInput = {
  title: string;
  metric: UserChallengeMetric;
  target: number;
  starts_at: string;
  ends_at: string;
};

export async function listUserChallenges(scope: "joined" | "open" = "joined"): Promise<UserChallenge[]> {
  const response = await authFetch(`/challenges?scope=${scope}`);
  if (!response.ok) throw new Error(`user_challenges_failed_${response.status}`);
  const body = (await response.json()) as { items: UserChallenge[] };
  return body.items;
}

export async function getUserChallenge(id: number): Promise<UserChallenge> {
  const response = await authFetch(`/challenges/${id}`);
  if (!response.ok) throw new Error(`user_challenge_failed_${response.status}`);
  return (await response.json()) as UserChallenge;
}

export async function createUserChallenge(input: CreateUserChallengeInput): Promise<UserChallenge> {
  const response = await authFetch("/challenges", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`user_challenge_create_failed_${response.status}: ${detail.slice(0, 80)}`);
  }
  return (await response.json()) as UserChallenge;
}

export async function joinUserChallenge(id: number): Promise<void> {
  const response = await authFetch(`/challenges/${id}/join`, { method: "POST" });
  if (!response.ok) throw new Error(`user_challenge_join_failed_${response.status}`);
}

export async function leaveUserChallenge(id: number): Promise<void> {
  const response = await authFetch(`/challenges/${id}/join`, { method: "DELETE" });
  if (!response.ok && response.status !== 204) {
    throw new Error(`user_challenge_leave_failed_${response.status}`);
  }
}

export async function deleteUserChallenge(id: number): Promise<void> {
  const response = await authFetch(`/challenges/${id}`, { method: "DELETE" });
  if (!response.ok && response.status !== 204) {
    throw new Error(`user_challenge_delete_failed_${response.status}`);
  }
}
