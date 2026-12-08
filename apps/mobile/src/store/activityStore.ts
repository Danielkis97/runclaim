import { create } from "zustand";
import type { ActivityType, LocalActivity, LiveActivityMetrics } from "../types/activity";
import type { AnalysisResponse } from "../types/analysis";
import type { GpsPoint } from "../types/gps";
import { ActivityRecorder } from "../services/activityRecorder";
import { saveActivity } from "../services/activityStorage";
import { clearActiveSession, getBackgroundPoints, saveActiveSession, sessionFromActivity } from "../services/activitySession";
import { recoverActiveActivity } from "../services/activityRecovery";
import { mergeGpsPoints } from "../services/gpsMerge";
import { startTracking, stopTracking, subscribeToLocationUpdates } from "../services/locationService";
import { useUserStore } from "./userStore";

const recorder = new ActivityRecorder();

export type RerunReference = {
  owner_id: string;
  owner_username: string;
  distance_m: number;
  duration_seconds: number;
  avg_pace_sec_km: number;
};

type ActivityState = {
  currentActivity: LocalActivity | null;
  latestFinishedActivity: LocalActivity | null;
  latestAnalysis: AnalysisResponse | null;
  rerunReference: RerunReference | null;
  pendingWorkoutId: string | null;
  plannedRouteId: number | null;
  metrics: LiveActivityMetrics | null;
  permissionDenied: boolean;
  backgroundEnabled: boolean;
  recoveryAvailable: boolean;
  trackingError?: string;
  start: (type: ActivityType) => Promise<void>;
  addPoint: (point: GpsPoint) => void;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  recover: () => Promise<LocalActivity | null>;
  discardRecovered: () => Promise<void>;
  finish: () => Promise<LocalActivity | null>;
  refreshMetrics: () => void;
  setLatestAnalysis: (analysis: AnalysisResponse | null) => void;
  setRerunReference: (ref: RerunReference | null) => void;
  setPendingWorkoutId: (id: string | null) => void;
  setPlannedRouteId: (id: number | null) => void;
  resetActivityState: () => void;
};

let unsubscribeLocation: (() => void) | null = null;

export const useActivityStore = create<ActivityState>((set, get) => ({
  currentActivity: null,
  latestFinishedActivity: null,
  latestAnalysis: null,
  rerunReference: null,
  pendingWorkoutId: null,
  plannedRouteId: null,
  metrics: null,
  permissionDenied: false,
  backgroundEnabled: false,
  recoveryAvailable: false,
  start: async (type) => {
    const existing = recorder.getActivity();
    if (existing?.status === "recording" || existing?.status === "paused") {
      // Tearing down a half-baked recording (e.g. previous permission denial,
      // hot reload) is safer than refusing to start a new one — the user just
      // tapped "start" so they expect a fresh activity, not an error.
      unsubscribeLocation?.();
      unsubscribeLocation = null;
      await stopTracking();
      recorder.resetActivity();
      await clearActiveSession();
    }
    const activity = recorder.startActivity(type);
    const profile = useUserStore.getState().user.trackingProfile ?? "balanced";
    await saveActiveSession(sessionFromActivity(activity, profile));
    set({ currentActivity: activity, metrics: recorder.calculateLiveMetrics(), permissionDenied: false, backgroundEnabled: false, trackingError: undefined });
    unsubscribeLocation?.();
    unsubscribeLocation = subscribeToLocationUpdates((point) => get().addPoint(point));
    try {
      const result = await startTracking(type, profile);
      set({ backgroundEnabled: result.backgroundEnabled });
    } catch (error) {
      unsubscribeLocation?.();
      unsubscribeLocation = null;
      recorder.resetActivity();
      await clearActiveSession();
      set({ currentActivity: null, metrics: null, permissionDenied: true, backgroundEnabled: false, trackingError: error instanceof Error ? error.message : "tracking_failed" });
    }
  },
  addPoint: (point) => {
    const activity = recorder.addGpsPoint(point);
    if (activity) saveActiveSession(sessionFromActivity(activity, useUserStore.getState().user.trackingProfile ?? "balanced"));
    set({ currentActivity: activity, metrics: recorder.calculateLiveMetrics(point.timestamp) });
  },
  pause: async () => {
    const activity = recorder.pauseActivity();
    // Await persistence: pause/resume are rare, user-initiated state changes
    // (like start/finish) and must survive a crash, or recovery would restore
    // the wrong status and lose the accumulated_paused_seconds bookkeeping.
    if (activity) await saveActiveSession(sessionFromActivity(activity, useUserStore.getState().user.trackingProfile ?? "balanced", [{ started_at: new Date().toISOString() }]));
    set({ currentActivity: activity, metrics: recorder.calculateLiveMetrics() });
  },
  resume: async () => {
    const activity = recorder.resumeActivity();
    if (activity) await saveActiveSession(sessionFromActivity(activity, useUserStore.getState().user.trackingProfile ?? "balanced"));
    set({ currentActivity: activity, metrics: recorder.calculateLiveMetrics() });
  },
  recover: async () => {
    const activity = await recoverActiveActivity();
    if (!activity) {
      set({ recoveryAvailable: false });
      return null;
    }
    recorder.restoreActivity(activity);
    set({ currentActivity: activity, metrics: recorder.calculateLiveMetrics(), recoveryAvailable: true });
    return activity;
  },
  discardRecovered: async () => {
    await stopTracking();
    await clearActiveSession();
    recorder.resetActivity();
    set({ currentActivity: null, metrics: null, recoveryAvailable: false });
  },
  finish: async () => {
    // Every step here is wrapped because Expo Go misses some of the native
    // modules (TaskManager etc.) and a single throw used to leave the app
    // stuck in a "recording" state with no way out except Home > Discard.
    try { await stopTracking(); } catch { /* best effort */ }
    unsubscribeLocation?.();
    unsubscribeLocation = null;
    let backgroundPoints: GpsPoint[] = [];
    try { backgroundPoints = await getBackgroundPoints(); } catch { /* no bg points is fine */ }
    const current = recorder.getActivity();
    if (current && backgroundPoints.length) {
      recorder.restoreActivity({ ...current, points: mergeGpsPoints(current.points, backgroundPoints) });
    }
    const activity = recorder.finishActivity();
    if (activity) {
      try { await saveActivity(activity); } catch { /* local persistence failure is non-fatal */ }
    }
    try { await clearActiveSession(); } catch { /* same */ }
    set({
      currentActivity: activity,
      latestFinishedActivity: activity,
      metrics: recorder.calculateLiveMetrics(),
      recoveryAvailable: false,
      permissionDenied: false,
      backgroundEnabled: false,
      trackingError: undefined,
    });
    return activity;
  },
  refreshMetrics: () => set({ metrics: recorder.calculateLiveMetrics() }),
  setLatestAnalysis: (latestAnalysis) => set({ latestAnalysis }),
  setRerunReference: (rerunReference) => set({ rerunReference }),
  setPendingWorkoutId: (pendingWorkoutId) => set({ pendingWorkoutId }),
  setPlannedRouteId: (plannedRouteId) => set({ plannedRouteId }),
  resetActivityState: () => {
    // Wipe all in-memory activity data (location history, metrics, analysis) and
    // tear down any live recording. Called on logout / 401 so the next account
    // on this device can't see the previous user's runs.
    unsubscribeLocation?.();
    unsubscribeLocation = null;
    try { void stopTracking(); } catch { /* best effort */ }
    recorder.resetActivity();
    void clearActiveSession();
    set({
      currentActivity: null,
      latestFinishedActivity: null,
      latestAnalysis: null,
      rerunReference: null,
      pendingWorkoutId: null,
      plannedRouteId: null,
      metrics: null,
      permissionDenied: false,
      backgroundEnabled: false,
      recoveryAvailable: false,
      trackingError: undefined,
    });
  },
}));
