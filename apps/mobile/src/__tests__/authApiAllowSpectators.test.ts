import { beforeEach, describe, expect, it, vi } from "vitest";

describe("updateProfile allow_spectators", () => {
  beforeEach(() => { vi.restoreAllMocks(); vi.resetModules(); });

  it("sends allow_spectators in the PATCH body and returns the updated user", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "u1", username: "u", email: "e", allow_spectators: true }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const { updateProfile } = await import("../services/authApi");
    const user = await updateProfile({ allow_spectators: true });
    expect(user.allow_spectators).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:8000/auth/me");
    expect(JSON.parse(init.body)).toMatchObject({ allow_spectators: true });
  });
});
