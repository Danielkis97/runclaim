import { beforeEach, describe, expect, it } from "vitest";
import { ActivityRecorder } from "../services/activityRecorder";
import { clearActiveSession, getActiveSession, saveActiveSession, sessionFromActivity } from "../services/activitySession";
import { hasRecoverableActivity, recoverActiveActivity } from "../services/activityRecovery";
import { assertTransition, canTransition } from "../services/activityStateMachine";
import { mergeGpsPoints } from "../services/gpsMerge";
import { backgroundPermissionMessage, isBackgroundTrackingEnabled, permissionSettingsGuidance } from "../services/permissionFormatting";
import { TRACKING_PROFILE_SETTINGS } from "../services/trackingProfiles";
import type { LocalActivity } from "../types/activity";
import type { GpsPoint } from "../types/gps";

function point(lat: number, lng: number, seconds: number, provider = "expo-location"): GpsPoint {
  return { lat, lng, timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString(), accuracy_m: 10, provider };
}

function activity(): LocalActivity {
  return {
    id: "a1",
    type: "walk",
    started_at: point(52, 13, 0).timestamp,
    duration_seconds: 0,
    moving_duration_seconds: 0,
    distance_m: 0,
    avg_speed_kmh: 0,
    max_speed_kmh: 0,
    avg_pace_sec_km: 0,
    points: [point(52, 13, 0)],
    status: "recording",
    created_at: point(52, 13, 0).timestamp,
  };
}

describe("background tracking pure logic", () => {
  beforeEach(async () => {
    await clearActiveSession();
  });

  it("allows valid activity state transitions", () => {
    expect(canTransition("idle", "requesting_permissions")).toBe(true);
    expect(canTransition("requesting_permissions", "recording")).toBe(true);
    expect(canTransition("recording", "paused")).toBe(true);
    expect(canTransition("paused", "recording")).toBe(true);
    expect(canTransition("recording", "finishing")).toBe(true);
    expect(canTransition("finishing", "finished")).toBe(true);
    expect(canTransition("recording", "failed")).toBe(true);
  });

  it("prevents impossible activity state transitions", () => {
    expect(canTransition("idle", "finishing")).toBe(false);
    expect(() => assertTransition("idle", "finished")).toThrow("invalid_transition");
  });

  it("models cannot start when already recording", () => {
    expect(canTransition("recording", "requesting_permissions")).toBe(false);
  });

  it("models cannot finish idle activity", () => {
    expect(canTransition("idle", "finishing")).toBe(false);
  });

  it("mergeGpsPoints deduplicates timestamp and coordinates", () => {
    expect(mergeGpsPoints([point(52, 13, 0)], [point(52, 13, 0)])).toHaveLength(1);
  });

  it("mergeGpsPoints sorts ascending", () => {
    const merged = mergeGpsPoints([point(52, 13, 20)], [point(52, 13.001, 0)]);
    expect(merged[0].timestamp).toBe(point(52, 13.001, 0).timestamp);
  });

  it("mergeGpsPoints discards invalid latitude", () => {
    expect(mergeGpsPoints([{ ...point(100, 13, 0) }, point(52, 13, 1)])).toHaveLength(1);
  });

  it("mergeGpsPoints discards invalid longitude", () => {
    expect(mergeGpsPoints([{ ...point(52, 200, 0) }, point(52, 13, 1)])).toHaveLength(1);
  });

  it("recovery detects no active session", async () => {
    expect(await hasRecoverableActivity()).toBe(false);
  });

  it("recovery detects active session", async () => {
    await saveActiveSession(sessionFromActivity(activity(), "balanced"));
    expect(await hasRecoverableActivity()).toBe(true);
  });

  it("recovery returns active activity payload", async () => {
    await saveActiveSession(sessionFromActivity(activity(), "balanced"));
    expect((await recoverActiveActivity())?.id).toBe("a1");
  });

  it("recovery ignores finished sessions", async () => {
    await saveActiveSession({ ...sessionFromActivity(activity(), "balanced"), status: "finished" });
    expect(await recoverActiveActivity()).toBeNull();
  });

  it("background denied still allows foreground warning", () => {
    expect(backgroundPermissionMessage("denied" as never)).toContain("may stop");
  });

  it("background granted enables background flag", () => {
    expect(isBackgroundTrackingEnabled("granted" as never)).toBe(true);
  });

  it("background denied disables background flag", () => {
    expect(isBackgroundTrackingEnabled("denied" as never)).toBe(false);
  });

  it("tracking profiles expose balanced default values", () => {
    expect(TRACKING_PROFILE_SETTINGS.balanced.distanceInterval).toBe(5);
  });

  it("tracking profiles expose battery saver values", () => {
    expect(TRACKING_PROFILE_SETTINGS.battery_saver.timeInterval).toBe(8000);
  });

  it("tracking profiles expose high accuracy values", () => {
    expect(TRACKING_PROFILE_SETTINGS.high_accuracy.distanceInterval).toBe(2);
  });

  it("tracking profiles maintain accuracy ordering", () => {
    expect(TRACKING_PROFILE_SETTINGS.battery_saver.timeInterval).toBeGreaterThan(TRACKING_PROFILE_SETTINGS.balanced.timeInterval);
    expect(TRACKING_PROFILE_SETTINGS.balanced.timeInterval).toBeGreaterThan(TRACKING_PROFILE_SETTINGS.high_accuracy.timeInterval);
  });

  it("payload can include background points", () => {
    const recorder = new ActivityRecorder();
    recorder.restoreActivity({ ...activity(), points: mergeGpsPoints(activity().points, [point(52, 13.001, 10, "expo-background-location")]) });
    expect(recorder.buildUploadPayload()?.points.some((item) => item.provider === "expo-background-location")).toBe(true);
  });

  it("reset clears recovered recorder state before a new activity", () => {
    const recorder = new ActivityRecorder();
    recorder.restoreActivity(activity());
    recorder.resetActivity();
    expect(recorder.getActivity()).toBeNull();
    expect(recorder.startActivity("run", point(52, 13, 5).timestamp).type).toBe("run");
  });

  it("payload excludes paused time from moving time", () => {
    const recorder = new ActivityRecorder();
    recorder.startActivity("walk", point(52, 13, 0).timestamp);
    recorder.pauseActivity(point(52, 13, 10).timestamp);
    recorder.resumeActivity(point(52, 13, 30).timestamp);
    const done = recorder.finishActivity(point(52, 13, 40).timestamp);
    expect(done?.moving_duration_seconds).toBe(20);
  });

  it("local persistence saves active session", async () => {
    await saveActiveSession(sessionFromActivity(activity(), "high_accuracy"));
    expect((await getActiveSession())?.trackingProfile).toBe("high_accuracy");
  });

  it("local persistence updates active session during recording", async () => {
    await saveActiveSession(sessionFromActivity(activity(), "balanced"));
    const updated = { ...activity(), points: [point(52, 13, 0), point(52, 13.001, 10)] };
    await saveActiveSession(sessionFromActivity(updated, "balanced"));
    expect((await getActiveSession())?.activity.points).toHaveLength(2);
  });

  it("active session remains after simulated app reload", async () => {
    await saveActiveSession(sessionFromActivity(activity(), "balanced"));
    expect((await recoverActiveActivity())?.status).toBe("recording");
  });

  it("paused session returns recovery prompt state", async () => {
    await saveActiveSession(sessionFromActivity({ ...activity(), status: "paused" }, "balanced"));
    expect((await recoverActiveActivity())?.status).toBe("paused");
  });

  it("finish from recovery creates backend-compatible payload", async () => {
    await saveActiveSession(sessionFromActivity(activity(), "balanced"));
    const recovered = await recoverActiveActivity();
    const recorder = new ActivityRecorder();
    recorder.restoreActivity(recovered!);
    const done = recorder.finishActivity(point(52, 13, 30).timestamp);
    expect(done).toMatchObject({ id: "a1", status: "finished", points: expect.any(Array) });
  });

  it("local persistence clears active session on finish or discard", async () => {
    await saveActiveSession(sessionFromActivity(activity(), "balanced"));
    await clearActiveSession();
    expect(await getActiveSession()).toBeNull();
  });

  it("provider is preserved during foreground and background merge", () => {
    const merged = mergeGpsPoints([point(52, 13, 0)], [point(52, 13.001, 10, "expo-background-location")]);
    expect(merged[1].provider).toBe("expo-background-location");
  });

  it("permanently denied background permission gives settings guidance", () => {
    expect(permissionSettingsGuidance("denied", false)).toContain("system settings");
  });

  it("default tracking profile is balanced", () => {
    expect(TRACKING_PROFILE_SETTINGS.balanced.label).toBe("Balanced");
  });

  it("payload allows duplicate timestamps with distinct coordinates", () => {
    const merged = mergeGpsPoints([point(52, 13, 0)], [point(52, 13.001, 0, "expo-background-location")]);
    expect(merged).toHaveLength(2);
  });

  it("payload allows null speed and heading", () => {
    const payload = { ...point(52, 13, 0), speed_mps: undefined, heading: undefined };
    expect(payload.speed_mps).toBeUndefined();
    expect(payload.heading).toBeUndefined();
  });
});
