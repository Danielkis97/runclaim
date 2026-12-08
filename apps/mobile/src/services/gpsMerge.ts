import type { GpsPoint } from "../types/gps";

export function mergeGpsPoints(...groups: GpsPoint[][]): GpsPoint[] {
  const seen = new Set<string>();
  return groups
    .flat()
    .filter(isValidPoint)
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
    .filter((point) => {
      const key = `${point.timestamp}:${point.lat.toFixed(7)}:${point.lng.toFixed(7)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function isValidPoint(point: GpsPoint): boolean {
  return Number.isFinite(point.lat) && Number.isFinite(point.lng) && point.lat >= -90 && point.lat <= 90 && point.lng >= -180 && point.lng <= 180 && !Number.isNaN(Date.parse(point.timestamp));
}
