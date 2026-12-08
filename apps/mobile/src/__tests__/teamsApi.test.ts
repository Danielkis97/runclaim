import { beforeEach, describe, expect, it, vi } from "vitest";
import { getTeamLeaderboard, TEAM_COLORS } from "../services/teamsApi";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("teamsApi", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("exposes exactly the four canonical colours", () => {
    expect(TEAM_COLORS).toEqual(["orange", "teal", "violet", "yellow"]);
  });

  it("fetches with the requested period", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ period: "month", entries: [], me_color: null, me: null }),
    }));
    const res = await getTeamLeaderboard("month");
    expect(res.period).toBe("month");
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/teams/leaderboard?period=month",
      expect.any(Object),
    );
  });

  it("surfaces backend failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    await expect(getTeamLeaderboard()).rejects.toThrow(/team_leaderboard_failed_500/);
  });
});
