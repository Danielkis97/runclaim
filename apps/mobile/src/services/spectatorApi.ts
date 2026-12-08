import { authFetch } from "./authFetch";

export type SpectatorRequestStatus = "pending" | "accepted" | "declined";

export type IncomingSpectatorRequest = {
  id: number;
  requester_id: string;
  requester_username: string | null;
  status: SpectatorRequestStatus;
  created_at: string;
};

export type OutgoingSpectatorRequest = {
  id: number;
  runner_id: string;
  runner_username: string | null;
  status: SpectatorRequestStatus;
  created_at: string;
};

export type Watcher = {
  id: number;
  requester_id: string;
  requester_username: string | null;
};

export type LivePosition = {
  active: boolean;
  activity_id?: string;
  activity_type?: string | null;
  lat?: number;
  lng?: number;
  accuracy_m?: number | null;
  speed_mps?: number | null;
  heading?: number | null;
  distance_m?: number;
  duration_seconds?: number;
  published_at?: string;
};

export async function requestSpectate(runnerUsername: string): Promise<{ id: number; status: string }> {
  const response = await authFetch("/spectate/request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ runner_username: runnerUsername }),
  });
  if (!response.ok) throw new Error(`spectate_request_failed_${response.status}`);
  return (await response.json()) as { id: number; status: string };
}

export async function listSpectatorRequests(): Promise<{
  incoming: IncomingSpectatorRequest[];
  outgoing: OutgoingSpectatorRequest[];
}> {
  const response = await authFetch("/spectate/requests");
  if (!response.ok) throw new Error(`spectate_list_failed_${response.status}`);
  return (await response.json()) as { incoming: IncomingSpectatorRequest[]; outgoing: OutgoingSpectatorRequest[] };
}

export async function acceptSpectatorRequest(id: number): Promise<void> {
  const response = await authFetch(`/spectate/requests/${id}/accept`, { method: "POST" });
  if (!response.ok) throw new Error(`spectate_accept_failed_${response.status}`);
}

export async function declineSpectatorRequest(id: number): Promise<void> {
  const response = await authFetch(`/spectate/requests/${id}/decline`, { method: "POST" });
  if (!response.ok) throw new Error(`spectate_decline_failed_${response.status}`);
}

export async function revokeSpectatorRequest(id: number): Promise<void> {
  const response = await authFetch(`/spectate/requests/${id}`, { method: "DELETE" });
  if (!response.ok && response.status !== 204) {
    throw new Error(`spectate_revoke_failed_${response.status}`);
  }
}

export async function publishPosition(payload: {
  activity_id: string;
  lat: number;
  lng: number;
  accuracy_m?: number | null;
  speed_mps?: number | null;
  heading?: number | null;
  distance_m: number;
  duration_seconds: number;
  activity_type?: string | null;
}): Promise<void> {
  const response = await authFetch("/spectate/position", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error(`publish_position_failed_${response.status}`);
}

export async function clearPosition(): Promise<void> {
  const response = await authFetch("/spectate/position", { method: "DELETE" });
  if (!response.ok && response.status !== 204) {
    throw new Error(`clear_position_failed_${response.status}`);
  }
}

export async function getRunnerPosition(runnerId: string): Promise<LivePosition> {
  const response = await authFetch(`/spectate/${encodeURIComponent(runnerId)}/position`);
  if (!response.ok) throw new Error(`get_position_failed_${response.status}`);
  return (await response.json()) as LivePosition;
}

export async function listWatchers(): Promise<Watcher[]> {
  const response = await authFetch("/spectate/watchers");
  if (!response.ok) throw new Error(`watchers_failed_${response.status}`);
  const body = (await response.json()) as { items: Watcher[] };
  return body.items;
}
