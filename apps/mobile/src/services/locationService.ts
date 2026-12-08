import * as Location from "expo-location";
import type { ActivityType } from "../types/activity";
import type { GpsPoint } from "../types/gps";
import { getCurrentPermissionStatus, requestBackgroundLocationPermissions, requestLocationPermissions } from "./permissions";
import { startBackgroundTracking, stopBackgroundTracking } from "./backgroundLocationTask";
import { getTrackingProfileConfig, type TrackingProfile } from "./trackingConfig";
import { useUserStore } from "../store/userStore";

type LocationCallback = (point: GpsPoint) => void;

let subscription: Location.LocationSubscription | null = null;
let fakeTimer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<LocationCallback>();

export { getCurrentPermissionStatus, requestLocationPermissions };

export async function startTracking(_activityType: ActivityType, profile: TrackingProfile = "balanced", background = true): Promise<{ backgroundEnabled: boolean }> {
  const granted = await requestLocationPermissions();
  if (!granted) throw new Error("location_permission_denied");
  await stopTracking();

  if (useUserStore.getState().user.fakeGpsEnabled) {
    await startFakeLoopWalk(profile);
    return { backgroundEnabled: false };
  }

  const config = getTrackingProfileConfig(profile);
  subscription = await Location.watchPositionAsync(
    {
      accuracy: config.accuracy,
      timeInterval: config.timeInterval,
      distanceInterval: config.distanceInterval,
    },
    (location) => {
      const point = toGpsPoint(location);
      listeners.forEach((listener) => listener(point));
    },
  );
  let backgroundEnabled = false;
  if (background) {
    try {
      if (await requestBackgroundLocationPermissions()) {
        await startBackgroundTracking(profile);
        backgroundEnabled = true;
      }
    } catch (error) {
      // Expo Go and some host environments don't support background location
      // updates. Foreground tracking is still running; surface that as a soft
      // failure rather than tearing the activity down.
      console.warn("background tracking unavailable:", error);
    }
  }
  return { backgroundEnabled };
}

export async function stopTracking(): Promise<void> {
  subscription?.remove();
  subscription = null;
  if (fakeTimer) {
    clearInterval(fakeTimer);
    fakeTimer = null;
  }
  await stopBackgroundTracking();
}

export function subscribeToLocationUpdates(callback: LocationCallback): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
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
    provider: "expo-location",
  };
}

// 250 m square loop walker. Reads real GPS once for the starting position
// so the loop sits where the user is, then emits points along the path.
// 250 m × 250 m closed loop = ~6 hex cells (H3 res 9 ≈ 100 m edge) so the
// capture mechanic visibly triggers without making the tester wait.
async function startFakeLoopWalk(profile: TrackingProfile): Promise<void> {
  const config = getTrackingProfileConfig(profile);
  const intervalMs = Math.max(config.timeInterval ?? 1000, 500);
  const origin = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const path = buildSquareLoop(origin.coords.latitude, origin.coords.longitude, 250);
  let idx = 0;
  const emit = () => {
    const corner = path[idx];
    const point: GpsPoint = {
      lat: corner.lat,
      lng: corner.lng,
      timestamp: new Date().toISOString(),
      accuracy_m: 6,
      altitude_m: undefined,
      speed_mps: 1.4,
      heading: corner.heading,
      provider: "fake-loop-walker",
    };
    listeners.forEach((listener) => listener(point));
    idx = (idx + 1) % path.length;
  };
  emit();
  fakeTimer = setInterval(emit, intervalMs);
}

function buildSquareLoop(originLat: number, originLng: number, edgeMeters: number): Array<{ lat: number; lng: number; heading: number }> {
  // Approximate metres → degrees at the origin latitude.
  const dLat = edgeMeters / 111_320;
  const dLng = edgeMeters / (111_320 * Math.cos((originLat * Math.PI) / 180));
  // 1 sample every ~5 m so a 250 m side has 50 interpolated points. At the
  // 'balanced' tracking profile's 2 s interval that's 5 m / 2 s = 2.5 m/s =
  // ~9 km/h, a realistic jog pace that passes anti-cheat instead of looking
  // like an 18 km/h sprint.
  const stepsPerSide = Math.max(4, Math.floor(edgeMeters / 5));
  const corners = [
    { lat: originLat, lng: originLng, heading: 0 },
    { lat: originLat + dLat, lng: originLng, heading: 0 },
    { lat: originLat + dLat, lng: originLng + dLng, heading: 90 },
    { lat: originLat, lng: originLng + dLng, heading: 180 },
    { lat: originLat, lng: originLng, heading: 270 },
  ];
  const path: Array<{ lat: number; lng: number; heading: number }> = [];
  for (let i = 0; i < corners.length - 1; i++) {
    const a = corners[i];
    const b = corners[i + 1];
    for (let s = 0; s < stepsPerSide; s++) {
      const t = s / stepsPerSide;
      path.push({
        lat: a.lat + (b.lat - a.lat) * t,
        lng: a.lng + (b.lng - a.lng) * t,
        heading: b.heading,
      });
    }
  }
  // Final point = origin so the polygon closes.
  path.push({ lat: originLat, lng: originLng, heading: 0 });
  return path;
}
