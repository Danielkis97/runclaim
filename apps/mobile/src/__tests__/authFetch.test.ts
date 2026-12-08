import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/tokenStorage", () => ({
  saveToken: vi.fn(async () => {}),
  getToken: vi.fn(async () => "stale-token"),
  clearToken: vi.fn(async () => {}),
}));

import { authFetch } from "../services/authFetch";
import { setUnauthorizedHandler, emitUnauthorized } from "../services/authEvents";

describe("authFetch 401 handling", () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = "http://test.local";
    vi.stubGlobal("fetch", vi.fn(async () => ({ status: 401 }) as never));
  });
  afterEach(() => {
    setUnauthorizedHandler(null);
    vi.unstubAllGlobals();
  });

  it("[wave3-#2] notifies the unauthorized handler and throws on 401", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    await expect(authFetch("/anything")).rejects.toThrow("authentication_required");
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("a 200 response does not notify the handler", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ status: 200 }) as never));
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    await authFetch("/ok");
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe("authEvents handler registration", () => {
  afterEach(() => setUnauthorizedHandler(null));

  it("emitUnauthorized invokes the registered handler, and is a no-op once cleared", () => {
    const fn = vi.fn();
    setUnauthorizedHandler(fn);
    emitUnauthorized();
    expect(fn).toHaveBeenCalledOnce();
    setUnauthorizedHandler(null);
    emitUnauthorized();
    expect(fn).toHaveBeenCalledOnce(); // not called again
  });
});
