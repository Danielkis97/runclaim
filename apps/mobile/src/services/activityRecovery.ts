import type { LocalActivity } from "../types/activity";
import { mergeGpsPoints } from "./gpsMerge";
import { getActiveSession, getBackgroundPoints } from "./activitySession";

export async function recoverActiveActivity(): Promise<LocalActivity | null> {
  const session = await getActiveSession();
  if (!session || (session.status !== "recording" && session.status !== "paused")) return null;
  const backgroundPoints = await getBackgroundPoints();
  return { ...session.activity, points: mergeGpsPoints(session.activity.points, backgroundPoints), status: session.status };
}

export async function hasRecoverableActivity(): Promise<boolean> {
  return (await recoverActiveActivity()) !== null;
}
