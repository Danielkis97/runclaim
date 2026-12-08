import { beforeEach, describe, expect, it, vi } from "vitest";

// Genuinely-async in-memory AsyncStorage so the read-modify-write race in
// appendBackgroundPoints can actually manifest (the real native module is
// async; the production memory-fallback only kicks in when getItem throws).
const { store, setItemDelays } = vi.hoisted(() => ({
  store: {} as Record<string, string>,
  // Per-call artificial latency for setItem, popped FIFO. Lets a test make an
  // earlier write resolve LATER than a later one to prove ordering is enforced.
  setItemDelays: [] as number[],
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => {
      await Promise.resolve();
      return k in store ? store[k] : null;
    },
    setItem: async (k: string, v: string) => {
      const delay = setItemDelays.shift() ?? 0;
      await new Promise((r) => setTimeout(r, delay));
      store[k] = v;
    },
    removeItem: async (k: string) => {
      await Promise.resolve();
      delete store[k];
    },
  },
}));

import { appendBackgroundPoints, getBackgroundPoints, clearActiveSession, saveActiveSession, getActiveSession, sessionFromActivity } from "../services/activitySession";
import type { GpsPoint } from "../types/gps";
import type { LocalActivity } from "../types/activity";

function p(lng: number, seconds: number): GpsPoint {
  return {
    lat: 52,
    lng,
    timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString(),
    accuracy_m: 10,
    provider: "expo-background-location",
  };
}

describe("appendBackgroundPoints concurrency", () => {
  beforeEach(async () => {
    for (const k of Object.keys(store)) delete store[k];
    await clearActiveSession();
  });

  it("does not lose points when many appends run concurrently", async () => {
    // [wave2-D] Fire 6 appends without awaiting between them — the unserialised
    // read-modify-write would let later writes clobber earlier ones (lost
    // update). The serialised chain must preserve every point.
    const appends = Array.from({ length: 6 }, (_, i) => appendBackgroundPoints([p(13 + i * 0.001, i)]));
    await Promise.all(appends);
    const stored = await getBackgroundPoints();
    expect(stored).toHaveLength(6);
  });

  it("accumulates across sequential appends", async () => {
    await appendBackgroundPoints([p(13.0, 0)]);
    await appendBackgroundPoints([p(13.001, 1)]);
    expect(await getBackgroundPoints()).toHaveLength(2);
  });
});

function activityWith(points: GpsPoint[]): LocalActivity {
  return {
    id: "act-1",
    type: "jog",
    status: "recording",
    started_at: new Date(Date.UTC(2026, 0, 1)).toISOString(),
    points,
  } as unknown as LocalActivity;
}

describe("saveActiveSession ordering", () => {
  beforeEach(async () => {
    for (const k of Object.keys(store)) delete store[k];
    setItemDelays.length = 0;
    await clearActiveSession();
  });

  it("persists the latest session even when an earlier write resolves slower", async () => {
    // addPoint/pause/resume fire saveActiveSession WITHOUT awaiting. Make the
    // first (1-point) write take 20ms and the second (2-point) write 0ms: an
    // unserialised implementation would let the slow first write land LAST and
    // clobber the newer state (a lost GPS point). The chain must serialise them
    // so storage ends on the 2-point session.
    setItemDelays.push(20, 0);
    void saveActiveSession(sessionFromActivity(activityWith([p(13.0, 0)]), "balanced"));
    const last = saveActiveSession(sessionFromActivity(activityWith([p(13.0, 0), p(13.001, 1)]), "balanced"));
    await last;
    const stored = await getActiveSession();
    expect(stored?.activity.points).toHaveLength(2);
  });
});
