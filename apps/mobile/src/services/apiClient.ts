import type { LocalActivity } from "../types/activity";
import type { AnalysisResponse } from "../types/analysis";
import { authFetch } from "./authFetch";

export async function analyzeActivity(payload: LocalActivity): Promise<AnalysisResponse> {
  const response = await authFetch("/activities/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error("backend_request_failed");
  return (await response.json()) as AnalysisResponse;
}
