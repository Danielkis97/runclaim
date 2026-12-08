import { describe, expect, it } from "vitest";
import { ActivityRecorder } from "../services/activityRecorder";
import {
  calculateAveragePace,
  calculateDistance,
  calculateGpsQualityEstimate,
  calculateMaxSpeed,
  calculateSegmentDistance,
  gpsQualityLabel,
} from "../services/activityMetrics";
import type { GpsPoint } from "../types/gps";

function point(lat: number, lng: number, seconds: number, accuracy_m = 10): GpsPoint {
  return {
    lat,
    lng,
    timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString(),
    accuracy_m,
  };
}

describe("activity metrics", () => {
  it("calculates segment distance with haversine preview", () => {
    const distance = calculateSegmentDistance(point(52.5, 13.4, 0), point(52.5, 13.401, 60));
    expect(distance).toBeGreaterThan(60);
    expect(distance).toBeLessThan(80);
  });

  it("sums route distance", () => {
    const distance = calculateDistance([point(52.5, 13.4, 0), point(52.5, 13.401, 60), point(52.501, 13.401, 120)]);
    expect(distance).toBeGreaterThan(170);
  });

  it("ignores duplicate points", () => {
    const points = [point(52.5, 13.4, 0), point(52.5, 13.4, 60), point(52.5, 13.401, 120)];
    expect(calculateDistance(points)).toBeLessThan(80);
  });

  it("ignores impossible client preview speed", () => {
    const distance = calculateDistance([point(52.5, 13.4, 0), point(52.6, 13.6, 10)]);
    expect(distance).toBe(0);
  });

  it("calculates average pace safely", () => {
    expect(calculateAveragePace(300, 1000)).toBe(300);
    expect(calculateAveragePace(300, 0)).toBe(0);
  });

  it("calculates max speed for plausible segments", () => {
    const speed = calculateMaxSpeed([point(52.5, 13.4, 0), point(52.5, 13.401, 60)]);
    expect(speed).toBeGreaterThan(3);
    expect(speed).toBeLessThan(6);
  });

  it("estimates gps quality labels", () => {
    expect(gpsQualityLabel([point(52.5, 13.4, 0, 10)])).toBe("Good");
    expect(gpsQualityLabel([point(52.5, 13.4, 0, 35)])).toBe("Okay");
    expect(gpsQualityLabel([point(52.5, 13.4, 0, 80)])).toBe("Poor");
    expect(calculateGpsQualityEstimate([point(52.5, 13.4, 0, 80)])).toBeLessThan(50);
  });

  it("excludes paused time from moving metrics", () => {
    const recorder = new ActivityRecorder();
    recorder.startActivity("walk", point(52.5, 13.4, 0).timestamp);
    recorder.addGpsPoint(point(52.5, 13.4, 0));
    recorder.pauseActivity(point(52.5, 13.4, 60).timestamp);
    recorder.resumeActivity(point(52.5, 13.4, 120).timestamp);
    recorder.addGpsPoint(point(52.5, 13.401, 180));
    const finished = recorder.finishActivity(point(52.5, 13.401, 180).timestamp);
    expect(finished?.duration_seconds).toBe(180);
    expect(finished?.moving_duration_seconds).toBe(120);
    expect(finished?.pause_ratio).toBeCloseTo(1 / 3);
  });

  it("serializes upload payload with backend-compatible GPS fields", () => {
    const recorder = new ActivityRecorder();
    recorder.startActivity("run", point(52.5, 13.4, 0).timestamp);
    recorder.addGpsPoint({ ...point(52.5, 13.4, 0), altitude_m: 40, speed_mps: 2.8, heading: 90, provider: "test" });
    const payload = recorder.buildUploadPayload();
    expect(payload?.type).toBe("run");
    expect(payload?.points[0]).toMatchObject({ lat: 52.5, lng: 13.4, accuracy_m: 10, altitude_m: 40, speed_mps: 2.8 });
  });
});
