import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  connectStrava,
  disconnectStrava,
  getStravaAuthUrl,
  getStravaStatus,
  pushActivityToStrava,
  setStravaAutoPush,
} from "../services/stravaApi";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("stravaApi", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("getStravaStatus returns linked:false when not connected", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ linked: false, athlete_id: null, auto_push: false, expires_at: null }),
    }));
    const status = await getStravaStatus();
    expect(status.linked).toBe(false);
    expect(fetch).toHaveBeenCalledWith("http://localhost:8000/strava/status", expect.any(Object));
  });

  it("getStravaAuthUrl exposes the mode flag", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ url: "stub://strava-auth?state=abc", mode: "stub" }),
    }));
    const res = await getStravaAuthUrl();
    expect(res.mode).toBe("stub");
    expect(res.url).toContain("stub://");
  });

  it("connectStrava posts the code", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ linked: true, athlete_id: "athlete-1", auto_push: true, expires_at: null }),
    }));
    const status = await connectStrava("stub:athlete-1");
    expect(status.linked).toBe(true);
    const call = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    expect(JSON.parse(call.body as string)).toEqual({ code: "stub:athlete-1" });
  });

  it("setStravaAutoPush PATCHes the flag", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ linked: true, athlete_id: "a", auto_push: false, expires_at: null }),
    }));
    const status = await setStravaAutoPush(false);
    expect(status.auto_push).toBe(false);
    const call = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    expect(call.method).toBe("PATCH");
    expect(JSON.parse(call.body as string)).toEqual({ enabled: false });
  });

  it("disconnectStrava throws on non-2xx", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    await expect(disconnectStrava()).rejects.toThrow(/strava_disconnect_failed_500/);
  });

  it("pushActivityToStrava returns the strava id", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ strava_activity_id: "stub-abc123" }),
    }));
    const id = await pushActivityToStrava("activity-1");
    expect(id).toBe("stub-abc123");
  });
});
