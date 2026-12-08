import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LocalActivity } from "../types/activity";
import type { AnalysisResponse } from "../types/analysis";
import { analysisHeadline, analysisRows } from "../services/analysisFormatter";

const activity: LocalActivity = {
  id: "local-1",
  type: "jog",
  started_at: "2026-01-01T00:00:00.000Z",
  ended_at: "2026-01-01T00:10:00.000Z",
  duration_seconds: 600,
  moving_duration_seconds: 600,
  distance_m: 1000,
  avg_speed_kmh: 6,
  max_speed_kmh: 8,
  avg_pace_sec_km: 600,
  pause_ratio: 0,
  gps_quality_estimate: 90,
  points: [],
  status: "finished",
  created_at: "2026-01-01T00:00:00.000Z",
};

const analysis: AnalysisResponse = {
  activity_id: "local-1",
  analysis_status: "valid_capture",
  activity_type: "jog",
  backend_metrics: {
    distance_m: 1000,
    duration_seconds: 600,
    moving_duration_seconds: 600,
    avg_speed_kmh: 6,
    max_speed_kmh: 8,
    avg_pace_sec_km: 600,
    pause_ratio: 0,
    gps_quality_score: 95,
  },
  anti_cheat: {
    score: 91,
    label: "verified",
    is_capture_eligible: true,
    public_message: "Activity analyzed. Territory capture was calculated by the backend.",
  },
  zone: {
    detected: true,
    is_valid: true,
    area_m2: 12000,
    perimeter_m: 500,
    h3_resolution: 10,
    cell_count: 3,
    claim_integrity: 1,
    invalid_reason: null,
  },
  capture: {
    captured_cells: 3,
    neutral_cells: 3,
    takeover_cells: 0,
    refreshed_cells: 0,
    protected_cells_blocked: 0,
    private_cells: 0,
  },
  scoring: {
    capture_score: 100,
    instant_points: 3,
    production_preview_per_hour: 3,
    decay_multiplier_now: 1,
  },
  leaderboard: {
    weekly_rank_before: null,
    weekly_rank_after: 1,
    weekly_points_added: 36,
    monthly_rank_before: null,
    monthly_rank_after: 1,
    monthly_points_added: 36,
  },
  debug: { warnings: [] },
};

describe("api client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("builds the correct analyze request", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => analysis });
    vi.stubGlobal("fetch", fetchMock);
    const { analyzeActivity } = await import("../services/apiClient");

    const result = await analyzeActivity(activity);

    expect(result.activity_id).toBe("local-1");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/activities/analyze",
      expect.objectContaining({
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(activity),
      }),
    );
  });

  it("handles failed backend request safely", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "http://localhost:8000");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }));
    const { analyzeActivity } = await import("../services/apiClient");

    await expect(analyzeActivity(activity)).rejects.toThrow("backend_request_failed");
  });

  it("handles missing backend configuration safely", async () => {
    vi.stubEnv("EXPO_PUBLIC_API_BASE_URL", "");
    const { analyzeActivity } = await import("../services/apiClient");

    await expect(analyzeActivity(activity)).rejects.toThrow("backend_not_connected");
  });
});

describe("analysis formatting", () => {
  it("maps backend response into display rows", () => {
    expect(analysisHeadline(analysis)).toBe("Territory captured");
    expect(analysisRows(analysis)).toContainEqual(["Captured cells", "3"]);
    expect(analysisRows(analysis)).toContainEqual(["Instant points", "3"]);
  });

  it("formats no-capture result distinctly", () => {
    expect(analysisHeadline({ ...analysis, analysis_status: "valid_activity_no_capture" })).toBe("No claimable zone");
  });
});
