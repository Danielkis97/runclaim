export type TrackingProfile = "battery_saver" | "balanced" | "high_accuracy";

export const DEFAULT_TRACKING_PROFILE: TrackingProfile = "balanced";

export const TRACKING_PROFILE_SETTINGS: Record<TrackingProfile, { timeInterval: number; distanceInterval: number; label: string }> = {
  battery_saver: { timeInterval: 8000, distanceInterval: 15, label: "Battery Saver" },
  balanced: { timeInterval: 3000, distanceInterval: 5, label: "Balanced" },
  high_accuracy: { timeInterval: 1000, distanceInterval: 2, label: "High Accuracy" },
};
