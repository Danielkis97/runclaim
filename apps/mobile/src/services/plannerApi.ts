import { authFetch } from "./authFetch";

export type WorkoutType = "easy" | "tempo" | "intervals" | "long" | "rest" | "race";

export type PlannedDay = {
  id: number;
  scheduled_date: string;
  workout_type: WorkoutType;
  target_distance_m: number | null;
  target_pace_sec_km: number | null;
  note: string | null;
  completed_at: string | null;
  completed_activity_id: string | null;
};

export type PlannerWeek = {
  week_start: string;
  days: Array<{ date: string; plan: PlannedDay | null }>;
};

export async function getPlannerWeek(start?: string): Promise<PlannerWeek> {
  const qs = start ? `?start=${encodeURIComponent(start)}` : "";
  const response = await authFetch(`/planner/week${qs}`);
  if (!response.ok) throw new Error(`planner_week_failed_${response.status}`);
  return (await response.json()) as PlannerWeek;
}

export type UpsertPlanInput = {
  scheduled_date: string;
  workout_type: WorkoutType;
  target_distance_m?: number;
  target_pace_sec_km?: number;
  note?: string;
};

export async function upsertPlannerDay(input: UpsertPlanInput): Promise<PlannedDay> {
  const response = await authFetch("/planner/day", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(`planner_upsert_failed_${response.status}`);
  return (await response.json()) as PlannedDay;
}

export async function deletePlannerDay(planId: number): Promise<void> {
  const response = await authFetch(`/planner/day/${planId}`, { method: "DELETE" });
  if (!response.ok && response.status !== 204) {
    throw new Error(`planner_delete_failed_${response.status}`);
  }
}
