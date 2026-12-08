import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPersonalStats } from "../services/statsApi";
import { getTeamChallenges } from "../services/teamsApi";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("challenges + stats api", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("getTeamChallenges hits /teams/challenges", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ period_start: null, period_end: null, me_color: null, entries: [] }),
    }));
    const res = await getTeamChallenges();
    expect(res.entries).toEqual([]);
    expect(fetch).toHaveBeenCalledWith("http://localhost:8000/teams/challenges", expect.any(Object));
  });

  it("getTeamChallenges surfaces failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    await expect(getTeamChallenges()).rejects.toThrow(/team_challenges_failed_500/);
  });

  it("getPersonalStats hits /stats/personal", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        records: { longest_run_m: 0, fastest_pace_sec_km: null, most_captures_in_week: 0 },
        weekly_distance: [],
        active_weekdays: {},
        totals: { activities: 0, distance_m: 0, duration_seconds: 0 },
      }),
    }));
    const res = await getPersonalStats();
    expect(res.totals.activities).toBe(0);
    expect(fetch).toHaveBeenCalledWith("http://localhost:8000/stats/personal", expect.any(Object));
  });
});
