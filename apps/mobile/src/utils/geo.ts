import type { GpsPoint } from "../types/gps";

const EARTH_RADIUS_M = 6371000;

export function haversineDistanceM(a: GpsPoint, b: GpsPoint): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function isDuplicatePoint(a: GpsPoint, b: GpsPoint): boolean {
  // A duplicate is the SAME reading — same instant AND same place. The old
  // OR-on-timestamp dropped two distinct cases: (1) two sources reporting
  // different coordinates at the same ISO second, and (2) consecutive dwell
  // samples at one spot with different timestamps — both legitimately distinct
  // points that addGpsPoint must keep (a zero-dt segment is still rejected for
  // distance separately, by the segment-speed guard).
  return (
    a.timestamp === b.timestamp &&
    Math.abs(a.lat - b.lat) < 0.000001 &&
    Math.abs(a.lng - b.lng) < 0.000001
  );
}

export function segmentSpeedKmh(a: GpsPoint, b: GpsPoint): number {
  const seconds = (Date.parse(b.timestamp) - Date.parse(a.timestamp)) / 1000;
  if (seconds <= 0) return Number.POSITIVE_INFINITY;
  return (haversineDistanceM(a, b) / seconds) * 3.6;
}

function toRad(value: number): number {
  return (value * Math.PI) / 180;
}
