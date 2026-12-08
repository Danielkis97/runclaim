import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("getSeasonAwards", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("parses the awards envelope", async () => {
    const payload = {
      awards: [
        {
          season_id: 5,
          season_name: "Month 2026-05",
          leaderboard_type: "overall",
          rank: 1,
          tier: "champion",
          points_snapshot: 99,
          created_at: "2026-06-01T00:05:00Z",
        },
      ],
      limit: 50,
      offset: 0,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }),
    );
    const { getSeasonAwards } = await import("../services/statsApi");
    const res = await getSeasonAwards();
    expect(res.limit).toBe(50);
    expect(res.offset).toBe(0);
    expect(res.awards[0].tier).toBe("champion");
    expect(res.awards[0].points_snapshot).toBe(99);
    expect(res.awards[0].season_name).toBe("Month 2026-05");
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/stats/season-awards?limit=50&offset=0",
      expect.any(Object),
    );
  });

  it("accepts custom limit and offset", async () => {
    const payload = { awards: [], limit: 10, offset: 20 };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }),
    );
    const { getSeasonAwards } = await import("../services/statsApi");
    const res = await getSeasonAwards(10, 20);
    expect(res.limit).toBe(10);
    expect(res.offset).toBe(20);
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/stats/season-awards?limit=10&offset=20",
      expect.any(Object),
    );
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }),
    );
    const { getSeasonAwards } = await import("../services/statsApi");
    await expect(getSeasonAwards()).rejects.toThrow(/season_awards_failed_401|authentication_required/);
  });
});
