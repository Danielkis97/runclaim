import { authFetch } from "./authFetch";

export type StravaStatus = {
  linked: boolean;
  athlete_id: string | null;
  auto_push: boolean;
  expires_at: string | null;
};

export type StravaAuthUrl = {
  url: string;
  mode: "stub" | "prod";
};

export async function getStravaStatus(): Promise<StravaStatus> {
  const response = await authFetch("/strava/status");
  if (!response.ok) throw new Error(`strava_status_failed_${response.status}`);
  return (await response.json()) as StravaStatus;
}

export async function getStravaAuthUrl(): Promise<StravaAuthUrl> {
  const response = await authFetch("/strava/auth-url");
  if (!response.ok) throw new Error(`strava_auth_url_failed_${response.status}`);
  return (await response.json()) as StravaAuthUrl;
}

export async function connectStrava(code: string): Promise<StravaStatus> {
  const response = await authFetch("/strava/connect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  if (!response.ok) throw new Error(`strava_connect_failed_${response.status}`);
  return (await response.json()) as StravaStatus;
}

export async function disconnectStrava(): Promise<void> {
  const response = await authFetch("/strava/disconnect", { method: "DELETE" });
  if (!response.ok) throw new Error(`strava_disconnect_failed_${response.status}`);
}

export async function setStravaAutoPush(enabled: boolean): Promise<StravaStatus> {
  const response = await authFetch("/strava/auto-push", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
  if (!response.ok) throw new Error(`strava_auto_push_failed_${response.status}`);
  return (await response.json()) as StravaStatus;
}

export async function pushActivityToStrava(activityId: string): Promise<string> {
  const response = await authFetch(`/strava/push/${encodeURIComponent(activityId)}`, {
    method: "POST",
  });
  if (!response.ok) throw new Error(`strava_push_failed_${response.status}`);
  const body = (await response.json()) as { strava_activity_id: string };
  return body.strava_activity_id;
}
