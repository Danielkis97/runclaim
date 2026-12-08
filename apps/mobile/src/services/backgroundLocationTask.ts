import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import type { GpsPoint } from "../types/gps";
import { appendBackgroundPoints } from "./activitySession";
import { BACKGROUND_LOCATION_TASK, getTrackingProfileConfig, type TrackingProfile } from "./trackingConfig";

try {
  TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
    if (error || !data) return;
    const locations = (data as { locations?: Location.LocationObject[] }).locations ?? [];
    const points = locations.map(toGpsPoint);
    await appendBackgroundPoints(points);
  });
} catch (error) {
  // Expo Go and other hosts that don't ship the TaskManager native module
  // will throw on defineTask. We fall back to foreground-only tracking,
  // which is wired up in locationService.ts.
  console.warn("background task registration skipped:", error);
}

export async function startBackgroundTracking(profile: TrackingProfile): Promise<void> {
  const config = getTrackingProfileConfig(profile);
  const started = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  if (started) return;
  await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
    accuracy: config.accuracy,
    timeInterval: config.timeInterval,
    distanceInterval: config.distanceInterval,
    pausesUpdatesAutomatically: false,
    foregroundService: {
      notificationTitle: "RunClaim is recording your activity",
      notificationBody: "Tracking distance, pace, and route.",
      notificationColor: "#FF6B1A",
    },
  });
}

export async function stopBackgroundTracking(): Promise<void> {
  try {
    const started = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    if (started) await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
  } catch (error) {
    // Expo Go doesn't implement these APIs. Stopping is a best-effort
    // operation; ignoring the failure keeps "Hold to stop" from crashing.
    console.warn("background tracking stop skipped:", error);
  }
}

function toGpsPoint(location: Location.LocationObject): GpsPoint {
  return {
    lat: location.coords.latitude,
    lng: location.coords.longitude,
    timestamp: new Date(location.timestamp).toISOString(),
    accuracy_m: location.coords.accuracy ?? undefined,
    altitude_m: location.coords.altitude ?? undefined,
    speed_mps: location.coords.speed ?? undefined,
    heading: location.coords.heading ?? undefined,
    provider: "expo-background-location",
  };
}
