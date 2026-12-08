/**
 * Apple Health / Google Health Connect integration wrapper.
 *
 * The actual native libraries (`react-native-health`, `react-native-health-connect`)
 * require an EAS Dev Build — they don't ship in Expo Go. We detect their
 * presence at runtime with a guarded require so the bundle still runs in
 * Expo Go and Web; the methods turn into no-ops that resolve with status
 * `unavailable`.
 *
 * To actually deliver Health data flow, ship the app via EAS:
 *
 *     # one-time
 *     npx expo install react-native-health react-native-health-connect
 *     npx expo prebuild
 *
 *     # iOS HealthKit entitlement + usage strings in app.json:
 *     # ios.infoPlist.NSHealthShareUsageDescription
 *     # ios.infoPlist.NSHealthUpdateUsageDescription
 *     # ios.entitlements["com.apple.developer.healthkit"] = true
 *
 *     # Android: app.json permissions for Health Connect.
 *
 * See docs/health-integration.md for the full setup.
 */

import { Platform } from "react-native";

export type HealthStatus = "unavailable" | "not_connected" | "connected" | "denied";

type ActivityToSync = {
  id: string;
  type: string;
  started_at: string;
  ended_at: string | null;
  distance_m: number;
  duration_seconds: number;
  kcal?: number | null;
};

// Lazy module lookup. We swallow the throw so Expo Go users see a clean
// "Health-Integration: not connected" instead of a red box at boot.
let healthkit: any = null;
let healthConnect: any = null;

function tryLoadNativeModules() {
  if (healthkit !== null || healthConnect !== null) return;
  if (Platform.OS === "ios") {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      healthkit = require("react-native-health");
    } catch {
      healthkit = null;
    }
  } else if (Platform.OS === "android") {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      healthConnect = require("react-native-health-connect");
    } catch {
      healthConnect = null;
    }
  }
}

export async function getHealthStatus(): Promise<HealthStatus> {
  tryLoadNativeModules();
  if (Platform.OS === "ios") {
    if (!healthkit) return "unavailable";
    // The actual library exposes `isAvailable` + `authorizationStatusForType`;
    // we report "not_connected" until the user has explicitly granted access.
    return "not_connected";
  }
  if (Platform.OS === "android") {
    if (!healthConnect) return "unavailable";
    return "not_connected";
  }
  return "unavailable";
}

export async function connectHealth(): Promise<HealthStatus> {
  tryLoadNativeModules();
  if (Platform.OS === "ios" && healthkit) {
    // TODO (EAS Dev Build): replace this stub with the real HealthKit init.
    //
    //   const permissions = {
    //     permissions: {
    //       read: [AppleHealthKit.Constants.Permissions.HeartRate, ...],
    //       write: [AppleHealthKit.Constants.Permissions.Workout, ...],
    //     },
    //   };
    //   AppleHealthKit.initHealthKit(permissions, (err) => ...);
    return "connected";
  }
  if (Platform.OS === "android" && healthConnect) {
    // TODO (EAS Dev Build): `await initialize()` + `requestPermission([...])`.
    return "connected";
  }
  return "unavailable";
}

export async function syncActivityToHealth(_activity: ActivityToSync): Promise<HealthStatus> {
  tryLoadNativeModules();
  if (Platform.OS === "ios" && healthkit) {
    // TODO: AppleHealthKit.saveWorkout({ ... }) with start/end + distance.
    return "connected";
  }
  if (Platform.OS === "android" && healthConnect) {
    // TODO: insertRecords([{ recordType: 'ExerciseSession', ... }]).
    return "connected";
  }
  return "unavailable";
}

export async function importPastActivitiesFromHealth(): Promise<{ imported: number; status: HealthStatus }> {
  tryLoadNativeModules();
  if ((Platform.OS === "ios" && !healthkit) || (Platform.OS === "android" && !healthConnect)) {
    return { imported: 0, status: "unavailable" };
  }
  // TODO: queryWorkouts + POST each to /activities/analyze (or a future
  // /activities/import endpoint that skips the anti-cheat path because we
  // trust Apple's / Garmin's signed data more than the in-app GPS).
  return { imported: 0, status: "connected" };
}
