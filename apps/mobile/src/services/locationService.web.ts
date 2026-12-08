// Web variant of the GPS service. Metro picks `.web.ts` automatically.
//
// Browsers don't expose background-location, and the foreground HTML5
// Geolocation API requires HTTPS + an explicit user prompt every session.
// For desktop testing we want something that "just walks" so the rest of
// the recording pipeline (route polyline, distance, pace, anti-cheat) can
// be exercised end-to-end without a real device.
//
// This module emits a deterministic random-walk around a fixed centre at
// the same cadence the native Location.watchPositionAsync would, so the
// LiveActivity timer, stats and route preview all light up the same way
// they would on a phone.

import type { ActivityType } from "../types/activity";
import type { GpsPoint } from "../types/gps";
import { type TrackingProfile } from "./trackingConfig";

type LocationCallback = (point: GpsPoint) => void;

const listeners = new Set<LocationCallback>();
let walkTimer: ReturnType<typeof setInterval> | null = null;
let walkState: { lat: number; lng: number; heading: number } | null = null;

// Centre the fake walk roughly in Berlin so the map preview lands on a
// recognisable city for screenshots. The walk drifts from here.
const ORIGIN = { lat: 52.505, lng: 13.405 };

const PROFILE_TO_INTERVAL_MS: Record<TrackingProfile, number> = {
  battery_saver: 4000,
  balanced: 2000,
  high_accuracy: 1000,
};

const PROFILE_TO_SPEED_MPS: Record<TrackingProfile, number> = {
  battery_saver: 1.4, // brisk walk
  balanced: 2.5, // jog
  high_accuracy: 3.5, // run
};

export async function requestLocationPermissions(): Promise<boolean> {
  // Browsers gate HTML5 geolocation behind a user prompt + HTTPS. We don't
  // need it for the fake walker so we just say yes.
  return true;
}

export async function getCurrentPermissionStatus(): Promise<string> {
  return "granted";
}

export async function startTracking(_type: ActivityType, profile: TrackingProfile = "balanced"): Promise<{ backgroundEnabled: boolean }> {
  await stopTracking();
  walkState = { lat: ORIGIN.lat, lng: ORIGIN.lng, heading: Math.random() * 2 * Math.PI };
  const intervalMs = PROFILE_TO_INTERVAL_MS[profile] ?? 2000;
  const speed = PROFILE_TO_SPEED_MPS[profile] ?? 2.5;

  // Emit a first sample immediately so the route appears right away.
  emit(walkState, speed);

  walkTimer = setInterval(() => {
    if (!walkState) return;
    walkState = stepWalk(walkState, speed, intervalMs / 1000);
    emit(walkState, speed);
  }, intervalMs);

  return { backgroundEnabled: false };
}

export async function stopTracking(): Promise<void> {
  if (walkTimer) {
    clearInterval(walkTimer);
    walkTimer = null;
  }
  walkState = null;
}

export function subscribeToLocationUpdates(callback: LocationCallback): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function stepWalk(state: { lat: number; lng: number; heading: number }, speedMps: number, dtSec: number) {
  // Bias the heading gently so the path curves like a real run rather than
  // walking in a straight line forever.
  const heading = state.heading + (Math.random() - 0.5) * 0.6;
  const distanceMeters = speedMps * dtSec;

  // Approximate metres → degrees at the current latitude.
  const dLat = (distanceMeters * Math.cos(heading)) / 111_320;
  const dLng = (distanceMeters * Math.sin(heading)) / (111_320 * Math.cos((state.lat * Math.PI) / 180));

  return {
    lat: state.lat + dLat,
    lng: state.lng + dLng,
    heading,
  };
}

function emit(state: { lat: number; lng: number; heading: number }, speedMps: number) {
  const point: GpsPoint = {
    lat: state.lat,
    lng: state.lng,
    timestamp: new Date().toISOString(),
    accuracy_m: 8,
    altitude_m: undefined,
    speed_mps: speedMps,
    heading: (state.heading * 180) / Math.PI,
    provider: "web-fake-walker",
  };
  for (const listener of listeners) listener(point);
}
