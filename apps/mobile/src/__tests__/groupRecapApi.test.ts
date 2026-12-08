import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("getGroupRecap", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("parses the group recap", async () => {
    const payload = {
      group: { id: 1, name: "Crew", status: "finished", started_at: "...", ended_at: "...", duration_seconds: 3600 },
      participants: [{ user_id: "u1", username: "alice", distance_m: 3000, captures: 2, co_captures: 1 }],
      totals: { distance_m: 3000, captures: 2, co_captures: 1, member_count: 1 },
      mvp: "u1",
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => payload }));
    const { getGroupRecap } = await import("../services/groupsApi");
    const r = await getGroupRecap(1);
    expect(r.mvp).toBe("u1");
    expect(r.participants[0].captures).toBe(2);
    expect(r.totals.member_count).toBe(1);
  });
});
