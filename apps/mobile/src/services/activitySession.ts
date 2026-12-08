import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ActivityType, LocalActivity } from "../types/activity";
import type { GpsPoint } from "../types/gps";
import type { TrackingProfile } from "./trackingConfig";

const SESSION_KEY = "runclaim.activeSession";
const BACKGROUND_POINTS_KEY = "runclaim.backgroundPoints";
let memorySession: ActiveActivitySession | null = null;
let memoryBackgroundPoints: GpsPoint[] = [];
// Serializes appendBackgroundPoints so concurrent background-task invocations
// can't interleave their read-modify-write of BACKGROUND_POINTS_KEY (a lost
// update that silently drops GPS points). Each append fully completes before
// the next begins.
let appendChain: Promise<void> = Promise.resolve();
// Serializes the session persistence writes. addPoint/pause/resume call
// saveActiveSession WITHOUT awaiting it, so two writes could otherwise resolve
// out of order and persist an OLDER session on top of a newer one — silently
// dropping the latest GPS point or a resume on crash/recovery. Chaining
// guarantees the last-enqueued write is the last to reach disk, so storage
// always converges on the most recent state.
let saveChain: Promise<void> = Promise.resolve();

export type ActiveActivitySession = {
  activityId: string;
  status: "recording" | "paused" | "finishing" | "finished" | "failed" | "discarded";
  type: ActivityType;
  started_at: string;
  pausedIntervals: Array<{ started_at: string; ended_at?: string }>;
  trackingProfile: TrackingProfile;
  activity: LocalActivity;
};

export function saveActiveSession(session: ActiveActivitySession): Promise<void> {
  // Reflect the latest state in memory immediately so synchronous readers and
  // the AsyncStorage-failure fallback always see the newest session, even
  // before the (serialized) disk write lands.
  memorySession = session;
  const run = async (): Promise<void> => {
    try {
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
    }
  };
  // Run after whatever is queued, whether it resolved or rejected, so one bad
  // write can't break the chain for the rest. `run` itself never rejects.
  saveChain = saveChain.then(run, run);
  return saveChain;
}

export async function getActiveSession(): Promise<ActiveActivitySession | null> {
  let raw: string | null = null;
  try {
    raw = await AsyncStorage.getItem(SESSION_KEY);
  } catch {
    return memorySession;
  }
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ActiveActivitySession;
  } catch {
    return null;
  }
}

export async function clearActiveSession(): Promise<void> {
  memorySession = null;
  memoryBackgroundPoints = [];
  try {
    await AsyncStorage.removeItem(SESSION_KEY);
    await AsyncStorage.removeItem(BACKGROUND_POINTS_KEY);
  } catch {
  }
}

export function appendBackgroundPoints(points: GpsPoint[]): Promise<void> {
  const run = async (): Promise<void> => {
    const existing = await getBackgroundPoints();
    memoryBackgroundPoints = [...existing, ...points];
    try {
      await AsyncStorage.setItem(BACKGROUND_POINTS_KEY, JSON.stringify(memoryBackgroundPoints));
    } catch {
    }
  };
  // Run after whatever is queued, whether it resolved or rejected, so one bad
  // append can't break the chain for the rest. `run` itself never rejects.
  appendChain = appendChain.then(run, run);
  return appendChain;
}

export async function getBackgroundPoints(): Promise<GpsPoint[]> {
  let raw: string | null = null;
  try {
    raw = await AsyncStorage.getItem(BACKGROUND_POINTS_KEY);
  } catch {
    return memoryBackgroundPoints;
  }
  if (!raw) return [];
  try {
    return JSON.parse(raw) as GpsPoint[];
  } catch {
    return [];
  }
}

export function sessionFromActivity(activity: LocalActivity, trackingProfile: TrackingProfile, pausedIntervals: ActiveActivitySession["pausedIntervals"] = []): ActiveActivitySession {
  return { activityId: activity.id, status: activity.status === "paused" ? "paused" : "recording", type: activity.type, started_at: activity.started_at, pausedIntervals, trackingProfile, activity };
}
