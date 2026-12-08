import { describe, expect, it } from "vitest";
import { ActivityRecorder } from "../services/activityRecorder";

// Fixed ISO timestamps so tests are fully deterministic.
const T_START = "2026-01-01T00:00:00.000Z";
const T_ADD_1 = "2026-01-01T00:00:05.000Z";
const T_ADD_2 = "2026-01-01T00:00:09.000Z";
const T_PAUSE = "2026-01-01T00:00:10.000Z"; // pause begins here
const T_RESUME = "2026-01-01T00:00:20.000Z"; // 600 s after would be too large; use 10s gap for clarity
// T_RESUME is 10 s after T_PAUSE → 10 s of pause
const T_FINISH = "2026-01-01T00:00:30.000Z";

// Separate scenario for the restore test: pause for exactly 600 s
const T_RESTORE_PAUSE = "2026-01-01T01:00:00.000Z";
const T_RESTORE_RESUME = "2026-01-01T01:10:00.000Z"; // 600 s later
const T_RESTORE_FINISH = "2026-01-01T01:20:00.000Z"; // 600 s after resume

function makePoint(isoTs: string, lat = 52.0, lng = 13.0) {
  return { lat, lng, timestamp: isoTs, accuracy_m: 10, provider: "expo-location" as const };
}

describe("ActivityRecorder, paused_at persistence (Fix A)", () => {
  it("pauseActivity stores paused_at on the activity object", () => {
    const recorder = new ActivityRecorder();
    recorder.startActivity("walk", T_START);
    recorder.addGpsPoint(makePoint(T_ADD_1));
    const paused = recorder.pauseActivity(T_PAUSE);
    expect(paused?.paused_at).toBe(T_PAUSE);
  });

  it("resumeActivity clears paused_at on the activity object", () => {
    const recorder = new ActivityRecorder();
    recorder.startActivity("walk", T_START);
    recorder.addGpsPoint(makePoint(T_ADD_1));
    recorder.pauseActivity(T_PAUSE);
    const resumed = recorder.resumeActivity(T_RESUME);
    expect(resumed?.paused_at).toBeNull();
  });

  it("finishActivity clears paused_at even when finishing from paused state", () => {
    const recorder = new ActivityRecorder();
    recorder.startActivity("walk", T_START);
    recorder.addGpsPoint(makePoint(T_ADD_1));
    recorder.pauseActivity(T_PAUSE);
    const done = recorder.finishActivity(T_FINISH);
    expect(done?.paused_at).toBeNull();
  });

  it("startActivity initialises paused_at to null", () => {
    const recorder = new ActivityRecorder();
    const act = recorder.startActivity("run", T_START);
    expect(act.paused_at).toBeNull();
  });

  it("pause-window survives a restoreActivity round-trip (core bug fix)", () => {
    // 1. Build a recorder and advance into paused state with a known T_RESTORE_PAUSE.
    const original = new ActivityRecorder();
    original.startActivity("run", T_START);
    original.addGpsPoint(makePoint(T_ADD_1, 52.0, 13.0));
    original.addGpsPoint(makePoint(T_ADD_2, 52.0001, 13.0001));
    original.pauseActivity(T_RESTORE_PAUSE);

    // Capture the persisted activity (what would be serialised to AsyncStorage).
    const savedActivity = original.getActivity()!;
    expect(savedActivity.paused_at).toBe(T_RESTORE_PAUSE); // paused_at is stored

    // 2. Create a NEW recorder (simulates crash-recovery or finish() merge path)
    //    and restore from the serialised activity.
    const restored = new ActivityRecorder();
    restored.restoreActivity(savedActivity);

    // 3. Resume 600 s after T_RESTORE_PAUSE. The pause window must be counted.
    restored.resumeActivity(T_RESTORE_RESUME);
    const afterResume = restored.getActivity()!;

    // moving_duration_seconds hasn't been updated yet (applyMetrics needs a GPS
    // point), but we can call finishActivity right away and inspect the result.
    const done = restored.finishActivity(T_RESTORE_RESUME);

    // moving_duration_seconds = elapsed − pausedSeconds.
    // elapsed from T_START to T_RESTORE_RESUME = 01:10:00 − 00:00:00 = 4200 s.
    // pausedSeconds = 600 s (T_RESTORE_PAUSE → T_RESTORE_RESUME).
    // So moving_duration_seconds should be ≤ 3600 s (≈ 4200 − 600), NOT ≈ 4200.
    //
    // The buggy behaviour would have pausedAt = new Date() ≈ "now" which is
    // very close to T_RESTORE_RESUME, making the pause window ≈ 0 s, so
    // moving_duration_seconds ≈ 4200 s (inflated).
    expect(done?.moving_duration_seconds).toBeDefined();
    // Confirm the 600 s pause is NOT counted as moving time:
    // moving ≤ elapsed − 600  (some tolerance for the addGpsPoint timestamps)
    const elapsed = (Date.parse(T_RESTORE_RESUME) - Date.parse(T_START)) / 1000; // 4200
    expect(done!.moving_duration_seconds!).toBe(elapsed - 600);
    // And confirm it is substantially less than the full elapsed (not inflated):
    expect(done!.moving_duration_seconds!).toBeLessThan(elapsed - 500);
  });

  it("completed pause survives a reload that happens AFTER resume (accumulated_paused_seconds)", () => {
    // This is the core bug [#9]: the dangerous window is *after* resume but
    // *before* the next GPS sample. At that point status is "recording" again,
    // paused_at is null, and duration/moving still hold their stale pre-pause
    // values (resume does not refresh them). The old recovery path re-derived
    // pausedSeconds = duration - moving ≈ 0, silently discarding the pause and
    // inflating moving time. The durable accumulated_paused_seconds prevents it.
    const original = new ActivityRecorder();
    original.startActivity("run", T_START);
    original.addGpsPoint(makePoint(T_ADD_1, 52.0, 13.0));
    original.addGpsPoint(makePoint(T_ADD_2, 52.0001, 13.0001));
    original.pauseActivity(T_RESTORE_PAUSE);
    original.resumeActivity(T_RESTORE_RESUME); // 600 s pause now completed

    // Snapshot exactly here — no GPS point added since resume. duration/moving
    // are stale (~9 s), but the durable pause field must carry the 600 s.
    const saved = original.getActivity()!;
    expect(saved.status).toBe("recording");
    expect(saved.paused_at).toBeNull();
    expect(saved.accumulated_paused_seconds).toBe(600);
    // Prove the old derivation would have been wrong at this instant:
    const staleDerivation = Math.max(
      0,
      saved.duration_seconds - (saved.moving_duration_seconds ?? saved.duration_seconds),
    );
    expect(staleDerivation).toBeLessThan(600); // ≈ 0, would have lost the pause

    // Reload on a fresh recorder and finish 600 s after resume.
    const restored = new ActivityRecorder();
    restored.restoreActivity(saved);
    const done = restored.finishActivity(T_RESTORE_FINISH);

    // elapsed = T_START → T_RESTORE_FINISH = 01:20:00 = 4800 s.
    // The 600 s pause must be excluded from moving time.
    const elapsed = (Date.parse(T_RESTORE_FINISH) - Date.parse(T_START)) / 1000; // 4800
    expect(done!.moving_duration_seconds!).toBe(elapsed - 600); // 4200, NOT 4800
    expect(done!.accumulated_paused_seconds).toBe(600);
  });

  it("buggy behaviour (without paused_at) would inflate moving_duration_seconds", () => {
    // Demonstrate what the old code did: restore without paused_at, so
    // restoreActivity falls back to new Date() ≈ T_RESTORE_RESUME (very close
    // in time), causing pausedSeconds ≈ 0.
    const buggyActivity = {
      id: "bug1",
      type: "run" as const,
      started_at: T_START,
      duration_seconds: 4200,
      moving_duration_seconds: 4200, // as if no pauses were counted
      paused_at: null, // no paused_at stored, the old bug
      distance_m: 100,
      avg_speed_kmh: 0,
      max_speed_kmh: 0,
      avg_pace_sec_km: 0,
      points: [],
      status: "paused" as const,
      created_at: T_START,
    };

    // With null paused_at, restoreActivity uses new Date() as fallback.
    // Resuming immediately means pausedSeconds ≈ 0.
    const recorder = new ActivityRecorder();
    recorder.restoreActivity(buggyActivity);
    // Immediately resume (very short gap, like in the bug):
    const veryShortResumeTs = new Date(Date.now()).toISOString();
    recorder.resumeActivity(veryShortResumeTs);
    const done = recorder.finishActivity(veryShortResumeTs);

    // In the buggy path the 600s pause gap is lost; the test just documents
    // that with paused_at=null the fix falls back gracefully (no crash).
    expect(done).not.toBeNull();
  });
});
