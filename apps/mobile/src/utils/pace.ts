export function paceSecPerKm(seconds: number, distanceM: number): number {
  if (seconds <= 0 || distanceM <= 0) return 0;
  return Math.round(seconds / (distanceM / 1000));
}

export function formatPace(secondsPerKm: number): string {
  if (!Number.isFinite(secondsPerKm) || secondsPerKm <= 0) return "--:--";
  const minutes = Math.floor(secondsPerKm / 60);
  const seconds = Math.round(secondsPerKm % 60);
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
