import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("getRecap prestige", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("parses the recap prestige block", async () => {
    const payload = {
      year: 2026,
      totals: { activities: 0, distance_m: 0, duration_seconds: 0, captures: 0, touch_captures: 0, group_co_captures: 0, distinct_regions: 0 },
      longest_run: null, best_month: null, heaviest_weekday: null,
      prestige: { season_award_count: 3, season_champion_count: 2,
                  region_titles: [{ period_label: "2026-05", region_name: "Bayern" }], region_title_count: 1 },
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }));
    const { getRecap } = await import("../services/statsApi");
    const r = await getRecap(2026);
    expect(r.prestige.season_champion_count).toBe(2);
    expect(r.prestige.region_titles[0].region_name).toBe("Bayern");
  });
});
