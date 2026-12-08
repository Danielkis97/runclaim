import type { GpsPoint } from "./gps";

export type ActivityType = "walk" | "power_walk" | "jog" | "run" | "walk_capture";
export type ActivityStatus = "recording" | "paused" | "finished" | "synced" | "failed" | "discarded";

export type LocalActivity = {
  id: string;
  user_id?: string;
  type: ActivityType;
  started_at: string;
  ended_at?: string;
  duration_seconds: number;
  moving_duration_seconds?: number;
  // Durable accumulated COMPLETED-pause time. Persisted on every metrics update,
  // resume and finish so recovery never has to re-derive it from
  // (duration - moving), which is stale in the window after a resume but before
  // the next GPS sample.
  accumulated_paused_seconds?: number;
  paused_at?: string | null;
  distance_m: number;
  avg_speed_kmh: number;
  max_speed_kmh: number;
  avg_pace_sec_km: number;
  pause_ratio?: number;
  gps_quality_estimate?: number;
  points: GpsPoint[];
  status: ActivityStatus;
  created_at: string;
};

export type LiveActivityMetrics = {
  elapsedSeconds: number;
  movingSeconds: number;
  distanceM: number;
  currentPaceSecKm: number;
  averagePaceSecKm: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  gpsQualityEstimate: number;
  gpsQualityLabel: "Good" | "Okay" | "Poor";
};
