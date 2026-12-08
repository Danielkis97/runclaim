import { describe, expect, it } from "vitest";
import { isDuplicatePoint } from "../utils/geo";
import type { GpsPoint } from "../types/gps";

const T1 = "2026-01-01T00:00:00.000Z";
const T2 = "2026-01-01T00:00:05.000Z";

function p(lat: number, lng: number, ts: string): GpsPoint {
  return { lat, lng, timestamp: ts, accuracy_m: 10, provider: "expo-location" };
}

describe("isDuplicatePoint", () => {
  it("treats an identical reading (same instant AND place) as a duplicate", () => {
    expect(isDuplicatePoint(p(52, 13, T1), p(52, 13, T1))).toBe(true);
  });

  it("keeps two points with the same timestamp but different coordinates", () => {
    // [wave2-F] Foreground + background sources can report different positions
    // at the same ISO second — they are distinct, not duplicates.
    expect(isDuplicatePoint(p(52, 13, T1), p(52.001, 13.001, T1))).toBe(false);
  });

  it("keeps consecutive dwell samples at one spot with different timestamps", () => {
    // [wave2-F] Standing still produces samples at ~the same place over time;
    // dropping them would erase the dwell evidence the backend scores on.
    expect(isDuplicatePoint(p(52, 13, T1), p(52, 13, T2))).toBe(false);
  });
});
