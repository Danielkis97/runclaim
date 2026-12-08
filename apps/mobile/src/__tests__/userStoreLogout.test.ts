import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock AsyncStorage before the store is imported so zustand's persist
// middleware can initialise without requiring native modules.
vi.mock("@react-native-async-storage/async-storage", () => {
  const store: Record<string, string> = {};
  return {
    default: {
      getItem: vi.fn(async (key: string) => store[key] ?? null),
      setItem: vi.fn(async (key: string, value: string) => { store[key] = value; }),
      removeItem: vi.fn(async (key: string) => { delete store[key]; }),
    },
  };
});

// Mock authApi so we can track when apiLogout is called.
vi.mock("../services/authApi", () => ({
  logout: vi.fn(async () => { /* intentionally empty, order tracking is done below */ }),
  updateProfile: vi.fn(async () => ({})),
}));

// Mock tokenStorage so we can track when clearToken is called.
vi.mock("../services/tokenStorage", () => ({
  saveToken: vi.fn(async () => {}),
  getToken: vi.fn(async () => null),
  clearToken: vi.fn(async () => {}),
}));

import { useUserStore } from "../store/userStore";
import { logout as apiLogout } from "../services/authApi";
import { clearToken } from "../services/tokenStorage";

describe("userStore logout ordering", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset the store state so each test starts clean.
    useUserStore.setState({ accessToken: "test-token", authUser: { id: "u1", email: "a@b.com", username: "runner" } as never });
  });

  it("calls apiLogout before clearToken (server revoke before local clear)", async () => {
    const callOrder: string[] = [];

    vi.mocked(apiLogout).mockImplementationOnce(async () => {
      callOrder.push("apiLogout");
    });
    vi.mocked(clearToken).mockImplementationOnce(async () => {
      callOrder.push("clearToken");
    });

    await useUserStore.getState().logout();

    expect(callOrder).toEqual(["apiLogout", "clearToken"]);
  });

  it("clears accessToken and authUser after logout", async () => {
    await useUserStore.getState().logout();

    const state = useUserStore.getState();
    expect(state.accessToken).toBeNull();
    expect(state.authUser).toBeNull();
  });
});
