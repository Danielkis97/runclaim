import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock AsyncStorage (used by the persisted userStore + activitySession) and the
// native location service so the store can load without native modules.
vi.mock("@react-native-async-storage/async-storage", () => {
  const store: Record<string, string> = {};
  return {
    default: {
      getItem: vi.fn(async (k: string) => store[k] ?? null),
      setItem: vi.fn(async (k: string, v: string) => { store[k] = v; }),
      removeItem: vi.fn(async (k: string) => { delete store[k]; }),
    },
  };
});
vi.mock("../services/locationService", () => ({
  startTracking: vi.fn(async () => {}),
  stopTracking: vi.fn(async () => {}),
  subscribeToLocationUpdates: vi.fn(() => () => {}),
}));

import { useActivityStore } from "../store/activityStore";

describe("activityStore.resetActivityState", () => {
  beforeEach(() => {
    // Simulate a previous user's session data sitting in the in-memory store.
    useActivityStore.setState({
      latestFinishedActivity: { id: "secret-run", points: [{ lat: 52, lng: 13 }] } as never,
      latestAnalysis: { activity_id: "secret-run" } as never,
      metrics: { distanceM: 1234 } as never,
      rerunReference: { owner_id: "u1" } as never,
      recoveryAvailable: true,
    });
  });

  it("[wave3-#1] wipes all in-memory activity data so it can't leak to the next account", () => {
    useActivityStore.getState().resetActivityState();
    const s = useActivityStore.getState();
    expect(s.currentActivity).toBeNull();
    expect(s.latestFinishedActivity).toBeNull();
    expect(s.latestAnalysis).toBeNull();
    expect(s.metrics).toBeNull();
    expect(s.rerunReference).toBeNull();
    expect(s.recoveryAvailable).toBe(false);
  });
});
