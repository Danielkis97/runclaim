import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRegionalLeaderboard, getBundeslandBattle, changeHomeRegion } from "../services/regionsApi";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("regionsApi", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("fetches with the requested period", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ period: "month", entries: [], me_region: null, me: null }),
    }));
    const res = await getRegionalLeaderboard("month");
    expect(res.period).toBe("month");
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/regions/leaderboard?period=month",
      expect.any(Object),
    );
  });

  it("defaults to week period", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ period: "week", entries: [], me_region: null, me: null }),
    }));
    await getRegionalLeaderboard();
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/regions/leaderboard?period=week",
      expect.any(Object),
    );
  });

  it("surfaces backend failure as an error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    await expect(getRegionalLeaderboard("week")).rejects.toThrow(/regions_leaderboard_failed_500/);
  });
});

describe("bundesland battle api", () => {
  it("getBundeslandBattle fetches the weekly battle", async () => {
    const payload = { week: "current", entries: [], my_region: null, my_contribution: null, my_region_top: [], champion: null };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }));
    const res = await getBundeslandBattle("current");
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/regions/battle?week=current"), expect.anything());
    expect(res.week).toBe("current");
  });

  it("changeHomeRegion surfaces the 429 cooldown", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false, status: 429,
      json: async () => ({ detail: { error: "region_change_cooldown", seconds_remaining: 100, next_change_after: "2026-06-20T00:00:00Z" } }),
    }));
    await expect(changeHomeRegion("DE-BW")).rejects.toThrow("region_change_cooldown");
  });
});
