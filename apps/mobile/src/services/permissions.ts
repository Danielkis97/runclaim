import * as Location from "expo-location";
export { backgroundPermissionMessage, isBackgroundTrackingEnabled } from "./permissionFormatting";

export async function requestLocationPermissions(): Promise<boolean> {
  const response = await Location.requestForegroundPermissionsAsync();
  return response.status === "granted";
}

export async function requestBackgroundLocationPermissions(): Promise<boolean> {
  const response = await Location.requestBackgroundPermissionsAsync();
  return response.status === "granted";
}

export async function getCurrentPermissionStatus(): Promise<Location.PermissionStatus> {
  const response = await Location.getForegroundPermissionsAsync();
  return response.status;
}

export async function getBackgroundPermissionStatus(): Promise<Location.PermissionStatus> {
  const response = await Location.getBackgroundPermissionsAsync();
  return response.status;
}
