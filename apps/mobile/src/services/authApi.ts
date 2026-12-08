import type { AuthResponse, AuthUser, PrivacyDefaultsPayload } from "../types/auth";
import { authFetch } from "./authFetch";
import { saveToken } from "./tokenStorage";

export async function register(email: string, username: string, password: string, ageConfirmed: boolean): Promise<AuthResponse> {
  const response = await authFetch("/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, username, password, age_confirmed: ageConfirmed }),
  });
  if (!response.ok) throw new Error(await readError(response));
  const body = (await response.json()) as AuthResponse;
  await saveToken(body.access_token);
  return body;
}

export async function login(email: string, password: string): Promise<AuthResponse> {
  const response = await authFetch("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new Error(await readError(response));
  const body = (await response.json()) as AuthResponse;
  await saveToken(body.access_token);
  return body;
}

export async function getMe(): Promise<AuthUser> {
  const response = await authFetch("/auth/me");
  if (!response.ok) throw new Error(await readError(response));
  return (await response.json()) as AuthUser;
}

export type UpdateProfileInput = {
  display_name?: string;
  email?: string;
  username?: string;
  movement_level?: string;
  onboarding_complete?: boolean;
  privacy_defaults?: PrivacyDefaultsPayload;
  tracking_profile?: string;
  avatar_url?: string | null;
  anonymous_leaderboard?: boolean;
  allow_spectators?: boolean;
  show_public_stats?: boolean;
  gps_retention_days?: number | null;
  weight_kg?: number;
  height_cm?: number;
  birth_year?: number;
  weekly_distance_goal_m?: number;
  weekly_run_count_goal?: number;
  region_code?: string;
  team_color?: "orange" | "teal" | "violet" | "yellow";
  muted_push_categories?: string;
  bio?: string;
  pinned_activity_id?: string;
};

export async function updateProfile(input: UpdateProfileInput): Promise<AuthUser> {
  const response = await authFetch("/auth/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await readError(response));
  return (await response.json()) as AuthUser;
}

export async function changePassword(input: { old_password: string; new_password: string }): Promise<void> {
  const response = await authFetch("/auth/change-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(await readError(response));
  // The server revoked the old token and issued a fresh one — persist it so
  // the session continues seamlessly (otherwise the next request 401s).
  const body = (await response.json()) as AuthResponse;
  await saveToken(body.access_token);
  // body.user is intentionally not propagated to the store: a password change
  // alters no user-visible profile field, so the cached authUser stays valid.
  // (If that ever changes, return the body and let the caller setAuthUser.)
}

export async function logout(): Promise<void> {
  // Best-effort server-side revocation. Even if it fails (offline, 5xx) the
  // caller still clears the local token — a revoked-but-not-cleared token is
  // safer than a cleared-but-still-valid one.
  try {
    await authFetch("/auth/logout", { method: "POST" });
  } catch {
    // swallow — local clear happens regardless
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  // Backend always 202 — we accept any 2xx response and surface nothing
  // sensitive to the caller.
  const response = await authFetch("/auth/forgot-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!response.ok) throw new Error(await readError(response));
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const response = await authFetch("/auth/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, new_password: newPassword }),
  });
  if (!response.ok) throw new Error(await readError(response));
}

export async function deleteAccount(): Promise<void> {
  const response = await authFetch("/auth/me", { method: "DELETE" });
  if (response.status !== 204 && !response.ok) throw new Error(await readError(response));
}

export async function requestAccountDeletion(): Promise<void> {
  const response = await authFetch("/auth/me/request-deletion", { method: "POST" });
  if (response.status !== 202 && !response.ok) throw new Error(await readError(response));
}

export async function confirmAccountDeletion(token: string): Promise<void> {
  const response = await authFetch("/auth/me/confirm-deletion", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (response.status !== 204 && !response.ok) throw new Error(await readError(response));
}

async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json();
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as { msg?: string; loc?: unknown[] };
      const field = Array.isArray(first.loc) ? first.loc[first.loc.length - 1] : undefined;
      const msg = typeof first.msg === "string" ? first.msg : "validation_failed";
      return field ? `${String(field)}: ${msg}` : msg;
    }
  } catch {
    /* fall through */
  }
  return `${response.status} ${response.statusText || "error"}`;
}
