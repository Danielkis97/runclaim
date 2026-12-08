import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("getMonthlyRecap", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("parses the monthly recap incl. prestige + deltas", async () => {
    const payload = {
      month_label: "2026-05",
      window_start: "2026-05-01T00:00:00+00:00",
      window_end: "2026-06-01T00:00:00+00:00",
      is_final: true,
      leaderboard_rank: 3,
      captures: 10,
      distance_m: 5000,
      run_count: 4,
      bundesland: null,
      streak_days: 7,
      active: true,
      prestige: [
        {
          leaderboard_type: "overall",
          rank: 1,
          tier: "champion",
          points_snapshot: 99,
        },
      ],
      deltas: {
        rank_delta: 5,
        distance_delta_m: 1000,
        distance_delta_pct: 25,
        captures_delta: 3,
      },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }),
    );
    const { getMonthlyRecap } = await import("../services/statsApi");
    const r = await getMonthlyRecap("last");
    expect(r.month_label).toBe("2026-05");
    expect(r.is_final).toBe(true);
    expect(r.leaderboard_rank).toBe(3);
    expect(r.prestige[0].tier).toBe("champion");
    expect(r.prestige[0].leaderboard_type).toBe("overall");
    expect(r.prestige[0].rank).toBe(1);
    expect(r.prestige[0].points_snapshot).toBe(99);
    expect(r.deltas?.rank_delta).toBe(5);
    expect(r.deltas?.distance_delta_m).toBe(1000);
    expect(r.deltas?.distance_delta_pct).toBe(25);
    expect(r.deltas?.captures_delta).toBe(3);
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/stats/monthly-recap?month=last",
      expect.any(Object),
    );
  });

  it("fetches for 'current' month with no deltas and empty prestige", async () => {
    const payload = {
      month_label: "2026-06",
      window_start: "2026-06-01T00:00:00+00:00",
      window_end: "2026-07-01T00:00:00+00:00",
      is_final: false,
      leaderboard_rank: null,
      captures: 2,
      distance_m: 3200,
      run_count: 2,
      bundesland: null,
      streak_days: 3,
      active: true,
      prestige: [],
      deltas: null,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }),
    );
    const { getMonthlyRecap } = await import("../services/statsApi");
    const r = await getMonthlyRecap("current");
    expect(r.month_label).toBe("2026-06");
    expect(r.is_final).toBe(false);
    expect(r.leaderboard_rank).toBeNull();
    expect(r.prestige).toHaveLength(0);
    expect(r.deltas).toBeNull();
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/stats/monthly-recap?month=current",
      expect.any(Object),
    );
  });

  it("fetches an explicit YYYY-MM month", async () => {
    const payload = {
      month_label: "2026-05",
      window_start: "2026-05-01T00:00:00+00:00",
      window_end: "2026-06-01T00:00:00+00:00",
      is_final: true,
      leaderboard_rank: 7,
      captures: 5,
      distance_m: 12000,
      run_count: 6,
      bundesland: {
        region_code: "BY",
        name: "Bayern",
        rank: 2,
        champion_region_code: "NW",
        champion_name: "Nordrhein-Westfalen",
      },
      streak_days: 14,
      active: true,
      prestige: [],
      deltas: {
        rank_delta: -2,
        distance_delta_m: 2000,
        distance_delta_pct: null,
        captures_delta: -1,
      },
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }),
    );
    const { getMonthlyRecap } = await import("../services/statsApi");
    const r = await getMonthlyRecap("2026-05");
    expect(r.month_label).toBe("2026-05");
    expect(r.bundesland?.region_code).toBe("BY");
    expect(r.bundesland?.rank).toBe(2);
    expect(r.deltas?.rank_delta).toBe(-2);
    expect(r.deltas?.distance_delta_pct).toBeNull();
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/stats/monthly-recap?month=2026-05",
      expect.any(Object),
    );
  });

  it("throws on non-ok response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }),
    );
    const { getMonthlyRecap } = await import("../services/statsApi");
    await expect(getMonthlyRecap()).rejects.toThrow(/monthly_recap_failed_401|authentication_required/);
  });
});
