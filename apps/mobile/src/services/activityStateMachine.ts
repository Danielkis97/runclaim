export type TrackingState = "idle" | "requesting_permissions" | "recording" | "paused" | "background_recording" | "recovering" | "finishing" | "finished" | "failed" | "discarded";

const transitions: Record<TrackingState, TrackingState[]> = {
  idle: ["requesting_permissions", "recovering"],
  requesting_permissions: ["recording", "failed"],
  recording: ["paused", "background_recording", "finishing", "failed"],
  background_recording: ["recording", "paused", "finishing", "failed"],
  paused: ["recording", "finishing", "discarded"],
  recovering: ["recording", "finishing", "discarded", "failed"],
  finishing: ["finished", "failed"],
  finished: ["idle"],
  failed: ["idle"],
  discarded: ["idle"],
};

export function canTransition(from: TrackingState, to: TrackingState): boolean {
  return transitions[from]?.includes(to) ?? false;
}

export function assertTransition(from: TrackingState, to: TrackingState): TrackingState {
  if (!canTransition(from, to)) throw new Error(`invalid_transition:${from}:${to}`);
  return to;
}
