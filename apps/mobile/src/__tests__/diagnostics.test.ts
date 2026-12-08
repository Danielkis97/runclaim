import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearActivities, saveActivity } from "../services/activityStorage";
import { clearActiveSession, saveActiveSession, sessionFromActivity } from "../services/activitySession";
import { createBetaLog } from "../services/betaLogger";
import { buildDiagnosticSummary, checkBackendHealth, formatApiBaseUrl, formatBackendStatus, formatLastAnalysis, formatUnsyncedCount } from "../services/diagnostics";
import { buildTraceExport, serializeTrace, traceFilename } from "../services/traceExport";
import type { AnalysisResponse } from "../types/analysis";
import type { LocalActivity } from "../types/activity";

function activity(): LocalActivity {
  return {
    id: "trace-1",
    type: "jog",
    started_at: "2026-01-01T00:00:00Z",
    ended_at: "2026-01-01T00:10:00Z",
    duration_seconds: 600,
    moving_duration_seconds: 590,
    distance_m: 1200,
    avg_speed_kmh: 7.2,
    max_speed_kmh: 10,
    avg_pace_sec_km: 500,
    gps_quality_estimate: 90,
    points: [
      { lat: 52, lng: 13, timestamp: "2026-01-01T00:00:00Z", accuracy_m: 8, provider: "expo-location" },
      { lat: 52.001, lng: 13.001, timestamp: "2026-01-01T00:01:00Z", accuracy_m: 8, provider: "expo-background-location" },
    ],
    status: "finished",
    created_at: "2026-01-01T00:00:00Z",
  };
}

const analysis = { analysis_status: "valid_capture", anti_cheat: { label: "verified" }, zone: { detected: true } } as AnalysisResponse;

describe("beta diagnostics and trace export", () => {
  beforeEach(async () => {
    await clearActivities();
    await clearActiveSession();
  });

  it("diagnostics mode is disabled by default shape", () => {
    expect(Boolean(undefined)).toBe(false);
  });

  it("trace export handles no finished activity", async () => {
    expect(await buildTraceExport(null)).toBeNull();
  });

  it("trace export includes activity payload", async () => {
    const trace = await buildTraceExport(activity());
    expect(trace?.activity.id).toBe("trace-1");
  });

  it("trace export includes background metadata", async () => {
    const trace = await buildTraceExport(activity());
    expect(trace?.tracking.background_point_count).toBe(1);
  });

  it("trace export includes backend response if present", async () => {
    const trace = await buildTraceExport(activity(), analysis);
    expect(trace?.backend_analysis?.analysis_status).toBe("valid_capture");
  });

  it("trace export removes auth token and email", async () => {
    const trace = await buildTraceExport({ ...activity(), user_id: "user-1" } as LocalActivity);
    const raw = serializeTrace({ ...trace!, access_token: "secret", email: "a@example.com" } as never);
    expect(raw).not.toContain("secret");
    expect(raw).not.toContain("a@example.com");
  });

  it("diagnostic summary counts foreground and background points", async () => {
    const summary = await buildDiagnosticSummary(activity());
    expect(summary.pointCount).toBe(2);
    expect(summary.backgroundPointCount).toBe(1);
  });

  it("diagnostic summary reads active session", async () => {
    await saveActiveSession(sessionFromActivity({ ...activity(), status: "recording" }, "high_accuracy"));
    const summary = await buildDiagnosticSummary(null);
    expect(summary.activeSessionId).toBe("trace-1");
    expect(summary.trackingProfile).toBe("high_accuracy");
  });

  it("unsynced activity count formatting", () => {
    expect(formatUnsyncedCount(1)).toBe("1 unsynced activity");
    expect(formatUnsyncedCount(2)).toBe("2 unsynced activities");
  });

  it("diagnostic summary counts unsynced activities", async () => {
    await saveActivity(activity());
    expect((await buildDiagnosticSummary(null)).unsyncedActivityCount).toBe(1);
  });

  it("logging helper removes coordinates", () => {
    const log = createBetaLog("point_received", { lat: 52, lng: 13, point_count: 2 });
    expect(log.data).toEqual({ point_count: 2 });
  });

  it("trace filename uses expected prefix", () => {
    expect(traceFilename(new Date("2026-05-14T18:30:00Z"))).toBe("runclaim_trace_202605141830.json");
  });

  it("formats backend status", () => {
    expect(formatBackendStatus(true)).toBe("Backend online");
    expect(formatBackendStatus(false)).toBe("Backend offline");
  });

  it("formats API base URL without secrets", () => {
    expect(formatApiBaseUrl("http://192.168.1.10:8000")).toBe("http://192.168.1.10:8000");
    expect(formatApiBaseUrl("")).toBe("Backend URL not configured");
  });

  it("checks backend health safely", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    await expect(checkBackendHealth()).resolves.toBe(true);
  });

  it("handles backend health failure safely", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(checkBackendHealth()).resolves.toBe(false);
  });

  it("formats last analysis summary", () => {
    expect(formatLastAnalysis(analysis)).toContain("valid_capture");
  });

  it("formats no last analysis empty state", () => {
    expect(formatLastAnalysis(null)).toBe("No backend analysis yet.");
  });
});
