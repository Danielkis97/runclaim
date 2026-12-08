import { authFetch } from "./authFetch";

export type Friend = {
  id: number;
  user_id: string;
  username: string;
  accepted_at: string | null;
};

export type IncomingRequest = {
  id: number;
  requester_id: string;
  requester_username: string;
  created_at: string;
};

export type OutgoingRequest = {
  id: number;
  addressee_id: string;
  addressee_username: string;
  created_at: string;
};

export type FriendsList = {
  friends: Friend[];
  incoming_requests: IncomingRequest[];
  outgoing_requests: OutgoingRequest[];
};

export async function getFriends(): Promise<FriendsList> {
  const response = await authFetch("/friends");
  if (!response.ok) throw new Error(`friends_failed_${response.status}`);
  return (await response.json()) as FriendsList;
}

export async function sendFriendRequest(username: string): Promise<void> {
  const response = await authFetch("/friends/request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username }),
  });
  if (!response.ok) {
    const detail = await readDetail(response);
    throw new Error(detail);
  }
}

export async function acceptFriendRequest(requestId: number): Promise<void> {
  const response = await authFetch(`/friends/${requestId}/accept`, { method: "POST" });
  if (!response.ok) throw new Error(`accept_failed_${response.status}`);
}

export async function declineFriendRequest(requestId: number): Promise<void> {
  const response = await authFetch(`/friends/${requestId}/decline`, { method: "POST" });
  if (!response.ok) throw new Error(`decline_failed_${response.status}`);
}

export async function unfriend(userId: string): Promise<void> {
  const response = await authFetch(`/friends/${encodeURIComponent(userId)}`, { method: "DELETE" });
  if (response.status !== 204 && !response.ok) throw new Error(`unfriend_failed_${response.status}`);
}

export type ReactionKey = "clap" | "strong" | "fire" | "wow" | "fast";

export const REACTION_EMOJI: Record<ReactionKey, string> = {
  clap: "👏",
  strong: "💪",
  fire: "🔥",
  wow: "🤯",
  fast: "⚡",
};

export async function giveKudos(activityId: string, reaction: ReactionKey = "clap"): Promise<void> {
  const response = await authFetch(`/activities/${encodeURIComponent(activityId)}/kudos`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reaction }),
  });
  if (!response.ok) throw new Error(`kudos_failed_${response.status}`);
}

export async function removeKudos(activityId: string): Promise<void> {
  const response = await authFetch(`/activities/${encodeURIComponent(activityId)}/kudos`, { method: "DELETE" });
  if (response.status !== 204 && !response.ok) throw new Error(`kudos_remove_failed_${response.status}`);
}

async function readDetail(response: Response): Promise<string> {
  try {
    const body = await response.json();
    if (typeof body.detail === "string") return body.detail;
  } catch {
    /* fall through */
  }
  return `friend_request_failed_${response.status}`;
}
