import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  acceptSpectatorRequest,
  clearPosition,
  declineSpectatorRequest,
  getRunnerPosition,
  listSpectatorRequests,
  listWatchers,
  publishPosition,
  requestSpectate,
  revokeSpectatorRequest,
} from "../services/spectatorApi";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("spectatorApi", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("requestSpectate posts runner_username", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ id: 1, status: "pending" }),
    }));
    await requestSpectate("bob");
    const call = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    expect(JSON.parse(call.body as string)).toEqual({ runner_username: "bob" });
  });

  it("listSpectatorRequests returns incoming+outgoing arrays", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ incoming: [], outgoing: [] }),
    }));
    const res = await listSpectatorRequests();
    expect(res.incoming).toEqual([]);
    expect(res.outgoing).toEqual([]);
  });

  it("accept and decline hit the right endpoints", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    await acceptSpectatorRequest(7);
    await declineSpectatorRequest(7);
    expect(fetchMock).toHaveBeenNthCalledWith(1, "http://localhost:8000/spectate/requests/7/accept", expect.any(Object));
    expect(fetchMock).toHaveBeenNthCalledWith(2, "http://localhost:8000/spectate/requests/7/decline", expect.any(Object));
  });

  it("revoke tolerates 204", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 204, json: async () => ({}) }));
    await expect(revokeSpectatorRequest(7)).resolves.toBeUndefined();
  });

  it("publishPosition posts the right body", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) }));
    await publishPosition({
      activity_id: "act-1",
      lat: 52.5,
      lng: 13.4,
      distance_m: 1000,
      duration_seconds: 300,
    });
    const call = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    expect(JSON.parse(call.body as string)).toMatchObject({ activity_id: "act-1", lat: 52.5, lng: 13.4 });
  });

  it("clearPosition tolerates 204", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 204, json: async () => ({}) }));
    await expect(clearPosition()).resolves.toBeUndefined();
  });

  it("getRunnerPosition returns active:false when no live data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ active: false }),
    }));
    const res = await getRunnerPosition("runner-1");
    expect(res.active).toBe(false);
  });

  it("listWatchers returns items", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ items: [{ id: 1, requester_id: "u", requester_username: "alice" }] }),
    }));
    const res = await listWatchers();
    expect(res.length).toBe(1);
    expect(res[0].requester_username).toBe("alice");
  });

  it("getRunnerPosition surfaces 403", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) }));
    await expect(getRunnerPosition("runner-x")).rejects.toThrow(/get_position_failed_403/);
  });
});
