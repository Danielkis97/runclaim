import { beforeEach, describe, expect, it, vi } from "vitest";
import { changePassword, deleteAccount, logout, updateProfile } from "../services/authApi";
import { clearToken, getToken, saveToken } from "../services/tokenStorage";

const updatedUser = {
  id: "user-1",
  email: "new@example.com",
  username: "newname",
  display_name: "New Display",
};

describe("profile mobile api", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    await clearToken();
    await saveToken("abc");
  });

  it("updateProfile sends PATCH and returns the updated user", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => updatedUser }));
    const user = await updateProfile({ display_name: "New Display" });
    expect(user.display_name).toBe("New Display");
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/auth/me",
      expect.objectContaining({ method: "PATCH" }),
    );
    const call = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    expect(JSON.parse(call.body as string)).toEqual({ display_name: "New Display" });
  });

  it("updateProfile surfaces server detail string on 409", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 409, json: async () => ({ detail: "email_already_registered" }) }));
    await expect(updateProfile({ email: "taken@example.com" })).rejects.toThrow("email_already_registered");
  });

  it("updateProfile surfaces pydantic field validation messages", async () => {
    const body = { detail: [{ loc: ["body", "username"], msg: "String should have at least 3 characters", type: "string_too_short" }] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 422, json: async () => body }));
    await expect(updateProfile({ username: "x" })).rejects.toThrow(/username: String should have at least 3 characters/);
  });

  it("changePassword sends POST and persists the new token", async () => {
    await clearToken();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ access_token: "rotated-token", user: { id: "u1" } }),
      }),
    );
    await changePassword({ old_password: "old", new_password: "newpassword1" });
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/auth/change-password",
      expect.objectContaining({ method: "POST" }),
    );
    expect(await getToken()).toBe("rotated-token");
  });

  it("changePassword surfaces invalid_old_password detail", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ detail: "invalid_old_password" }) }));
    await expect(changePassword({ old_password: "wrong", new_password: "newpassword1" })).rejects.toThrow("invalid_old_password");
  });

  it("deleteAccount sends DELETE", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 204, json: async () => ({}) }));
    await deleteAccount();
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/auth/me",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("deleteAccount surfaces server error on non-2xx", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, statusText: "Server Error", json: async () => ({}) }));
    await expect(deleteAccount()).rejects.toThrow(/500/);
  });

  it("logout posts to /auth/logout", async () => {
    await saveToken("tok");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ ok: true }) }));
    await logout();
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8000/auth/logout",
      expect.objectContaining({ method: "POST" }),
    );
  });
});
