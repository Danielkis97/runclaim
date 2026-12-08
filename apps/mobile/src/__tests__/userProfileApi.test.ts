import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("getUserProfile prestige", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.resetModules();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("parses the prestige block", async () => {
    const payload = {
      id: "u", username: "runner-abc", avatar_url: null, is_self: false, is_friend: false,
      anonymous: true, stats_public: false, lifetime: null, recent_activities: [],
      prestige: {
        achievements: [{ key: "monthly_champion", title: "Monats-Champion", tier: "gold" }],
        season_award_count: 3,
        region_titles: { count: 2, recent: [{ period_label: "2026-05", region_name: "Bayern" }] },
      },
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }));
    const { getUserProfile } = await import("../services/userProfileApi");
    const p = await getUserProfile("u");
    expect(p.prestige.achievements[0].tier).toBe("gold");
    expect(p.prestige.season_award_count).toBe(3);
    expect(p.prestige.region_titles.recent[0].region_name).toBe("Bayern");
  });
});

describe("userProfileApi kudo fields", () => {
  beforeEach(() => { vi.restoreAllMocks(); vi.resetModules(); });
  it("parses kudo state on recent activities", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: "u1", username: "u", avatar_url: null, is_self: false, is_friend: true,
        anonymous: false, stats_public: true, lifetime: null,
        recent_activities: [{ id: "a1", type: "run", started_at: null, distance_m: 1, duration_seconds: 1, analysis_status: "x", kudo_count: 2, i_gave_kudos: true, my_reaction: "fire" }],
        prestige: { achievements: [], season_award_count: 0, region_titles: { count: 0, recent: [] } },
      }),
    }));
    const { getUserProfile } = await import("../services/userProfileApi");
    const p = await getUserProfile("u1");
    expect(p.recent_activities[0].kudo_count).toBe(2);
    expect(p.recent_activities[0].my_reaction).toBe("fire");
  });
});
