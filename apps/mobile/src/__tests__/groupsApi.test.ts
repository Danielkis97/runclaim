import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createGroup,
  finishGroup,
  joinGroupByCode,
  leaveGroup,
  myGroups,
  startGroup,
} from "../services/groupsApi";
import { clearToken, saveToken } from "../services/tokenStorage";

describe("groupsApi", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("tok-12345");
  });

  it("createGroup posts the name", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        id: 1, name: "Crew", creator_id: "u", status: "lobby",
        invite_code: "ABC", started_at: null, ended_at: null,
        created_at: "x", members: [],
      }),
    }));
    const group = await createGroup("Crew");
    expect(group.name).toBe("Crew");
    const call = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    expect(JSON.parse(call.body as string)).toEqual({ name: "Crew" });
  });

  it("joinGroupByCode posts the invite_code", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        id: 1, name: "Crew", creator_id: "u", status: "lobby",
        invite_code: "ABC", started_at: null, ended_at: null,
        created_at: "x", members: [],
      }),
    }));
    await joinGroupByCode("ABC");
    const call = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    expect(JSON.parse(call.body as string)).toEqual({ invite_code: "ABC" });
  });

  it("startGroup and finishGroup hit the right endpoints", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 1, name: "", creator_id: "u", status: "active", invite_code: "X", started_at: "n", ended_at: null, created_at: "x", members: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await startGroup(7);
    await finishGroup(7);
    expect(fetchMock).toHaveBeenNthCalledWith(1, "http://localhost:8000/groups/7/start", expect.any(Object));
    expect(fetchMock).toHaveBeenNthCalledWith(2, "http://localhost:8000/groups/7/finish", expect.any(Object));
  });

  it("leaveGroup tolerates 204", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 204, json: async () => ({}) }));
    await expect(leaveGroup(7)).resolves.toBeUndefined();
  });

  it("myGroups returns the items array", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ items: [] }),
    }));
    const result = await myGroups();
    expect(result).toEqual([]);
  });
});
