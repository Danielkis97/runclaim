import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicRoute } from "../services/routesApi";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("public-route api", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("getPublicRoute hits the right path", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "x", owner_id: "u", owner_username: "bob", type: "run", distance_m: 0, duration_seconds: 0, avg_pace_sec_km: 0, points: [] }),
    }));
    await getPublicRoute("owner-1", "activity-1");
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/activities/public/owner-1/activity-1",
      expect.any(Object),
    );
  });
});
