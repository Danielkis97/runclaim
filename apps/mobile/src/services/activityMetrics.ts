import type { LiveActivityMetrics } from "../types/activity";
import type { GpsPoint } from "../types/gps";
import { haversineDistanceM, isDuplicatePoint, segmentSpeedKmh } from "../utils/geo";
import { paceSecPerKm } from "../utils/pace";
import { secondsBetween } from "../utils/time";

const MAX_CLIENT_SEGMENT_SPEED_KMH = 30;
const MAX_CLIENT_ACCURACY_M = 100;

export function calculateSegmentDistance(pointA: GpsPoint, pointB: GpsPoint): number {
  if (!isValidSegment(pointA, pointB)) return 0;
  return haversineDistanceM(pointA, pointB);
}

export function calculateDistance(points: GpsPoint[]): number {
  return points.reduce((total, point, index) => {
    if (index === 0) return total;
    return total + calculateSegmentDistance(points[index - 1], point);
  }, 0);
}

export function calculateElapsedTime(startedAt: string, nowIso: string): number {
  return secondsBetween(startedAt, nowIso);
}

export function calculateMovingTime(points: GpsPoint[], pausedSeconds = 0): number {
  if (points.length < 2) return 0;
  return Math.max(0, secondsBetween(points[0].timestamp, points[points.length - 1].timestamp) - pausedSeconds);
}

export function calculateCurrentPace(points: GpsPoint[]): number {
  if (points.length < 2) return 0;
  const recent = points.slice(-4);
  return paceSecPerKm(timeSpanSeconds(recent), calculateDistance(recent));
}

export function calculateAveragePace(durationSeconds: number, distanceM: number): number {
  return paceSecPerKm(durationSeconds, distanceM);
}

export function calculateMaxSpeed(points: GpsPoint[]): number {
  let max = 0;
  for (let index = 1; index < points.length; index += 1) {
    const speed = segmentSpeedKmh(points[index - 1], points[index]);
    if (Number.isFinite(speed) && speed <= MAX_CLIENT_SEGMENT_SPEED_KMH) max = Math.max(max, speed);
  }
  return max;
}

export function calculateGpsQualityEstimate(points: GpsPoint[]): number {
  const last = points[points.length - 1];
  if (!last?.accuracy_m) return 30;
  if (last.accuracy_m <= 20) return 95;
  if (last.accuracy_m <= 50) return 70;
  return 35;
}

export function gpsQualityLabel(points: GpsPoint[]): LiveActivityMetrics["gpsQualityLabel"] {
  const last = points[points.length - 1];
  if (!last?.accuracy_m || last.accuracy_m > 50) return "Poor";
  return last.accuracy_m <= 20 ? "Good" : "Okay";
}

export function buildMetrics(points: GpsPoint[], startedAt: string, nowIso: string, pausedSeconds = 0): LiveActivityMetrics {
  const elapsedSeconds = calculateElapsedTime(startedAt, nowIso);
  const movingSeconds = Math.max(0, elapsedSeconds - pausedSeconds);
  const distanceM = calculateDistance(points);
  return {
    elapsedSeconds,
    movingSeconds,
    distanceM,
    currentPaceSecKm: calculateCurrentPace(points),
    averagePaceSecKm: calculateAveragePace(movingSeconds, distanceM),
    avgSpeedKmh: movingSeconds > 0 ? (distanceM / movingSeconds) * 3.6 : 0,
    maxSpeedKmh: calculateMaxSpeed(points),
    gpsQualityEstimate: calculateGpsQualityEstimate(points),
    gpsQualityLabel: gpsQualityLabel(points),
  };
}

function isValidSegment(a: GpsPoint, b: GpsPoint): boolean {
  if (isDuplicatePoint(a, b)) return false;
  if (!Number.isFinite(Date.parse(a.timestamp)) || !Number.isFinite(Date.parse(b.timestamp))) return false;
  if ((b.accuracy_m ?? 0) > MAX_CLIENT_ACCURACY_M) return false;
  return segmentSpeedKmh(a, b) <= MAX_CLIENT_SEGMENT_SPEED_KMH;
}

function timeSpanSeconds(points: GpsPoint[]): number {
  if (points.length < 2) return 0;
  return secondsBetween(points[0].timestamp, points[points.length - 1].timestamp);
}
