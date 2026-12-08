import type { AnalysisResponse } from "../types/analysis";
import type { LocalActivity } from "../types/activity";
import { getActivities } from "./activityStorage";
import { getActiveSession, getBackgroundPoints } from "./activitySession";

export type DiagnosticSummary = {
  activityState: string;
  activeSessionId: string | null;
  pointCount: number;
  backgroundPointCount: number;
  lastGpsTimestamp: string | null;
  lastGpsAccuracy: number | null;
  lastGpsProvider: string | null;
  trackingProfile: string;
  unsyncedActivityCount: number;
  lastAnalysisStatus?: string | null;
};

export async function buildDiagnosticSummary(currentActivity: LocalActivity | null, analysis?: AnalysisResponse | null): Promise<DiagnosticSummary> {
  const session = await getActiveSession();
  const backgroundPoints = await getBackgroundPoints();
  const activities = await getActivities();
  const activity = currentActivity ?? session?.activity ?? activities[0] ?? null;
  const last = activity?.points.at(-1) ?? null;
  return {
    activityState: activity?.status ?? "idle",
    activeSessionId: session?.activityId ?? null,
    pointCount: activity?.points.length ?? 0,
    backgroundPointCount: backgroundPoints.length || activity?.points.filter((point) => point.provider === "expo-background-location").length || 0,
    lastGpsTimestamp: last?.timestamp ?? null,
    lastGpsAccuracy: last?.accuracy_m ?? null,
    lastGpsProvider: last?.provider ?? null,
    trackingProfile: session?.trackingProfile ?? "balanced",
    unsyncedActivityCount: activities.filter((item) => item.status !== "synced").length,
    lastAnalysisStatus: analysis?.analysis_status ?? null,
  };
}

export function formatUnsyncedCount(count: number): string {
  return `${count} unsynced ${count === 1 ? "activity" : "activities"}`;
}

export function formatBackendStatus(online: boolean): string {
  return online ? "Backend online" : "Backend offline";
}

export function formatApiBaseUrl(value = process.env.EXPO_PUBLIC_API_BASE_URL): string {
  return value || "Backend URL not configured";
}

export async function checkBackendHealth(): Promise<boolean> {
  const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (!API_BASE_URL) return false;
  try {
    const response = await fetch(`${API_BASE_URL}/health`);
    return response.ok;
  } catch {
    return false;
  }
}

export function formatLastAnalysis(analysis?: AnalysisResponse | null): string {
  if (!analysis) return "No backend analysis yet.";
  return `${analysis.analysis_status} / ${analysis.anti_cheat?.label ?? "unknown"} / zone ${analysis.zone?.detected ? "yes" : "no"}`;
}
