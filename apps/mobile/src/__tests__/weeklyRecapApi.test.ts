import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, saveToken } from "../services/tokenStorage";
import { getWeeklyRecap } from "../services/statsApi";

describe("weekly recap api", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("fetches the recap for a given week", async () => {
    const payload = {
      week_label: "2026-W24", window_start: "", window_end: "", is_final: true,
      leaderboard_rank: 4, captures: 23, distance_m: 18200, run_count: 5,
      bundesland: null, streak_days: 12, active: true,
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }));
    const res = await getWeeklyRecap("last");
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/stats/weekly-recap?week=last"), expect.anything());
    expect(res.captures).toBe(23);
    expect(res.is_final).toBe(true);
  });
});
