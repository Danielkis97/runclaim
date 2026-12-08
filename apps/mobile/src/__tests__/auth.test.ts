import { beforeEach, describe, expect, it, vi } from "vitest";
import { login, register } from "../services/authApi";
import { authFetch } from "../services/authFetch";
import { createPrivacyZone } from "../services/privacyZoneApi";
import { clearToken, getToken, saveToken } from "../services/tokenStorage";
import { isCurrentUserEntry } from "../services/leaderboardFormatter";
import { ownerLabel } from "../services/mapFormatter";
import type { TerritoryCell } from "../types/map";

const authResponse = {
  access_token: "token-1",
  token_type: "bearer",
  user: { id: "user-1", email: "a@example.com", username: "runner" },
};

function mapCell(overrides: Partial<TerritoryCell> = {}): TerritoryCell {
  return {
    h3_cell_id: "8a1",
    owner_user_id: "user-1",
    owner_is_current_user: true,
    display_owner_label: "You",
    status: "protected",
    captured_at: null,
    protected_until: null,
    current_multiplier: 1,
    base_value: 1,
    points_per_hour: 1,
    lifetime_owner_count: 1,
    privacy_status: null,
    boundary: [[13, 52]],
    center: { lat: 52, lng: 13 },
    ...overrides,
  };
}

describe("auth mobile helpers", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
  });

  it("register sends credentials and stores token", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => authResponse }));
    await register("a@example.com", "runner", "secret123", true);
    expect(fetch).toHaveBeenCalledWith("http://localhost:8000/auth/register", expect.objectContaining({ method: "POST" }));
    expect(await getToken()).toBe("token-1");
  });

  it("login sends credentials", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => authResponse }));
    await login("a@example.com", "secret123");
    expect(fetch).toHaveBeenCalledWith("http://localhost:8000/auth/login", expect.objectContaining({ method: "POST" }));
  });

  it("token storage saves and clears token", async () => {
    await saveToken("abc");
    expect(await getToken()).toBe("abc");
    await clearToken();
    expect(await getToken()).toBeNull();
  });

  it("authFetch attaches bearer token", async () => {
    await saveToken("abc");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) }));
    await authFetch("/health");
    const headers = vi.mocked(fetch).mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer abc");
  });

  it("401 clears token", async () => {
    await saveToken("abc");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }));
    await expect(authFetch("/users/me/stats")).rejects.toThrow("authentication_required");
    expect(await getToken()).toBeNull();
  });

  it("formats private and own cell labels", () => {
    expect(ownerLabel(mapCell())).toBe("Your territory");
    expect(ownerLabel(mapCell({ owner_user_id: null, owner_is_current_user: false, display_owner_label: "Private", status: "private" }))).toBe("Private");
  });

  it("detects current leaderboard user", () => {
    expect(isCurrentUserEntry({ rank: 1, user_id: "u1", username: "runner", points_total: 1, capture_points: 1, hold_points: 0, activity_points: 0, cells_captured: 1, cells_held_current: 1, distance_m: 1, activity_count: 1 }, "u1")).toBe(true);
  });

  it("formats privacy zone create request", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: 1 }) }));
    await createPrivacyZone({ center_lat: 52, center_lng: 13, radius_m: 500, type: "home", public_claims_allowed: false });
    expect(fetch).toHaveBeenCalledWith("http://localhost:8000/privacy-zones", expect.objectContaining({ method: "POST" }));
  });
});
