import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("getRegionAwards", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("parses the region awards envelope", async () => {
    const payload = { awards: [{ period_label: "2026-05", period_start: "2026-05-01T00:00:00Z",
      region_code: "DE-BY", region_name: "Bayern", rank: 1, tier: "champion",
      score_snapshot: 2.0, members_count: 3, created_at: "2026-06-01T06:20:00Z" }], limit: 50, offset: 0 };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }));
    const { getRegionAwards } = await import("../services/statsApi");
    const res = await getRegionAwards();
    expect(res.awards[0].region_name).toBe("Bayern");
    expect(res.awards[0].tier).toBe("champion");
    expect(fetch).toHaveBeenCalledWith("http://localhost:8000/stats/region-awards?limit=50&offset=0", expect.any(Object));
  });
});
