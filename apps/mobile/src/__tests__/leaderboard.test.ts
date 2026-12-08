import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaderboardEmptyState, leaderboardFailureMessage, leaderboardLabel, rankMovement } from "../services/leaderboardFormatter";
import { formatPoints, formatRank } from "../services/pointsFormatter";

describe("leaderboard formatting", () => {
  it("formats labels", () => {
    expect(leaderboardLabel("walking")).toBe("Gehen");
    expect(leaderboardLabel("running")).toBe("Laufen");
  });

  it("formats empty and failure states", () => {
    expect(leaderboardEmptyState(0)).toBe("No entries yet. Run a loop to land on the board.");
    expect(leaderboardEmptyState(1)).toBeNull();
    expect(leaderboardFailureMessage()).toBe("Can't load the board right now. Try again in a moment.");
  });

  it("formats rank movement", () => {
    expect(rankMovement(null, 9)).toBeNull();
    expect(rankMovement(12, 9)).toBe("+3 ranks");
    expect(rankMovement(9, 12)).toBe("-3 ranks");
  });

  it("formats points and rank", () => {
    expect(formatPoints(1234)).toBe("1,234 pts");
    expect(formatRank(7)).toBe("#7");
    expect(formatRank(null)).toBe("-");
  });
});

describe("leaderboard api", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("requests leaderboard by kind", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ leaderboard_type: "weekly", season: null, entries: [], me: null }) });
    vi.stubGlobal("fetch", fetchMock);
    const { getLeaderboard } = await import("../services/leaderboardApi");
    await getLeaderboard("weekly");
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8000/leaderboards/weekly?scope=global");
  });

  it("handles user stats mapping", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ user_id: "dev-user", weekly_points: 10, current_cells_held: 2 }) }));
    const { getUserStats } = await import("../services/userStatsApi");
    const stats = await getUserStats();
    expect(stats.weekly_points).toBe(10);
    expect(stats.current_cells_held).toBe(2);
  });
});
