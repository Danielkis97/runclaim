export function backgroundPermissionMessage(status: string): string {
  if (status === "granted") return "Background tracking enabled. You can lock the screen during an activity.";
  if (status === "denied") return "Tracking may stop when the screen is locked or the app is backgrounded.";
  return "Background location is needed for locked-screen tracking.";
}

export function isBackgroundTrackingEnabled(status: string): boolean {
  return status === "granted";
}

export function permissionSettingsGuidance(status: string, canAskAgain = true): string | null {
  if (status === "denied" && !canAskAgain) return "Open system settings to enable background location.";
  return null;
}
