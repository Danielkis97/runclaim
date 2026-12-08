import type { AnalysisResponse } from "../types/analysis";
import type { LocalActivity } from "../types/activity";
import { getBackgroundPoints, getActiveSession } from "./activitySession";

export type RunClaimTrace = {
  schema: "runclaim.trace.v1";
  exported_at: string;
  app: { name: "RunClaim"; version: string };
  platform: string;
  tracking: {
    profile: string;
    background_point_count: number;
    recovery_used: boolean;
  };
  permissions?: Record<string, string>;
  activity: LocalActivity;
  local_metrics: {
    duration_seconds: number;
    moving_duration_seconds?: number;
    distance_m: number;
    point_count: number;
    max_speed_kmh: number;
    gps_quality_estimate?: number;
  };
  backend_analysis?: AnalysisResponse;
};

export async function buildTraceExport(activity: LocalActivity | null, analysis?: AnalysisResponse | null, platform = "unknown"): Promise<RunClaimTrace | null> {
  if (!activity) return null;
  const session = await getActiveSession();
  const backgroundPoints = await getBackgroundPoints();
  return {
    schema: "runclaim.trace.v1",
    exported_at: new Date().toISOString(),
    app: { name: "RunClaim", version: "0.1.0" },
    platform,
    tracking: {
      profile: session?.trackingProfile ?? "balanced",
      background_point_count: backgroundPoints.length || activity.points.filter((point) => point.provider === "expo-background-location").length,
      recovery_used: Boolean(session),
    },
    activity,
    local_metrics: {
      duration_seconds: activity.duration_seconds,
      moving_duration_seconds: activity.moving_duration_seconds,
      distance_m: activity.distance_m,
      point_count: activity.points.length,
      max_speed_kmh: activity.max_speed_kmh,
      gps_quality_estimate: activity.gps_quality_estimate,
    },
    backend_analysis: analysis ?? undefined,
  };
}

export function serializeTrace(trace: RunClaimTrace): string {
  return JSON.stringify(removeSensitiveFields(trace), null, 2);
}

export function traceFilename(date = new Date()): string {
  return `runclaim_trace_${date.toISOString().slice(0, 16).replace(/[-:T]/g, "")}.json`;
}

function removeSensitiveFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(removeSensitiveFields);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !["access_token", "token", "password", "email"].includes(key))
      .map(([key, item]) => [key, removeSensitiveFields(item)]));
  }
  return value;
}
