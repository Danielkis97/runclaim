import { beforeEach, describe, expect, it, vi } from "vitest";

describe("rivals api", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("fetches the rivals overview", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ nemesis: null, rivals: [] }) });
    vi.stubGlobal("fetch", fetchMock);
    const { getRivals } = await import("../services/rivalsApi");
    const data = await getRivals();
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8000/rivals");
    expect(data.rivals).toEqual([]);
    expect(data.nemesis).toBeNull();
  });

  it("fetches a rival detail by id", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        rival: { user_id: "u1", username: "x", anonymous: false, taken_from_me: 2, taken_by_me: 0, net: -2, last_clash_at: null },
        reclaim: { cells: [], count: 0, center: null },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const { getRivalDetail } = await import("../services/rivalsApi");
    const detail = await getRivalDetail("u1");
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8000/rivals/u1");
    expect(detail.rival.net).toBe(-2);
  });

  it("throws when the overview request is not ok", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    const { getRivals } = await import("../services/rivalsApi");
    await expect(getRivals()).rejects.toThrow();
  });
});
