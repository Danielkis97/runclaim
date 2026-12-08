import * as Location from "expo-location";
import { DEFAULT_TRACKING_PROFILE, TRACKING_PROFILE_SETTINGS, type TrackingProfile } from "./trackingProfiles";

export const BACKGROUND_LOCATION_TASK = "runclaim.background-location";

export const TRACKING_PROFILES: Record<TrackingProfile, { accuracy: Location.Accuracy; timeInterval: number; distanceInterval: number; label: string }> = {
  battery_saver: { accuracy: Location.Accuracy.Balanced, ...TRACKING_PROFILE_SETTINGS.battery_saver },
  balanced: { accuracy: Location.Accuracy.High, ...TRACKING_PROFILE_SETTINGS.balanced },
  high_accuracy: { accuracy: Location.Accuracy.BestForNavigation, ...TRACKING_PROFILE_SETTINGS.high_accuracy },
};

export function getTrackingProfileConfig(profile: TrackingProfile = DEFAULT_TRACKING_PROFILE) {
  return TRACKING_PROFILES[profile] ?? TRACKING_PROFILES.balanced;
}

export type { TrackingProfile };
