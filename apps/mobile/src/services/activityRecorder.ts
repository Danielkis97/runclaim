import type { ActivityType, LocalActivity, LiveActivityMetrics } from "../types/activity";
import type { GpsPoint } from "../types/gps";
import { isDuplicatePoint } from "../utils/geo";
import { buildMetrics } from "./activityMetrics";

export class ActivityRecorder {
  private activity: LocalActivity | null = null;
  private pausedAt: string | null = null;
  private pausedSeconds = 0;

  startActivity(type: ActivityType, nowIso = new Date().toISOString()): LocalActivity {
    this.pausedAt = null;
    this.pausedSeconds = 0;
    this.activity = {
      id: createId(),
      type,
      started_at: nowIso,
      duration_seconds: 0,
      moving_duration_seconds: 0,
      accumulated_paused_seconds: 0,
      paused_at: null,
      distance_m: 0,
      avg_speed_kmh: 0,
      max_speed_kmh: 0,
      avg_pace_sec_km: 0,
      pause_ratio: 0,
      gps_quality_estimate: 0,
      points: [],
      status: "recording",
      created_at: nowIso,
    };
    return this.activity;
  }

  addGpsPoint(point: GpsPoint): LocalActivity | null {
    if (!this.activity || this.activity.status !== "recording") return this.activity;
    const last = this.activity.points[this.activity.points.length - 1];
    if (last && isDuplicatePoint(last, point)) return this.activity;
    this.activity.points = [...this.activity.points, point];
    this.applyMetrics(point.timestamp);
    return this.activity;
  }

  pauseActivity(nowIso = new Date().toISOString()): LocalActivity | null {
    if (!this.activity || this.activity.status !== "recording") return this.activity;
    this.pausedAt = nowIso;
    this.activity.status = "paused";
    this.activity.paused_at = nowIso;
    return this.activity;
  }

  resumeActivity(nowIso = new Date().toISOString()): LocalActivity | null {
    if (!this.activity || this.activity.status !== "paused") return this.activity;
    if (this.pausedAt) this.pausedSeconds += Math.max(0, (Date.parse(nowIso) - Date.parse(this.pausedAt)) / 1000);
    this.pausedAt = null;
    this.activity.paused_at = null;
    // Persist the just-completed pause immediately — otherwise a reload before
    // the next GPS sample (which would refresh duration/moving) loses it.
    this.activity.accumulated_paused_seconds = this.pausedSeconds;
    this.activity.status = "recording";
    return this.activity;
  }

  finishActivity(nowIso = new Date().toISOString()): LocalActivity | null {
    if (!this.activity) return null;
    if (this.activity.status === "paused" && this.pausedAt) {
      this.pausedSeconds += Math.max(0, (Date.parse(nowIso) - Date.parse(this.pausedAt)) / 1000);
    }
    this.activity.accumulated_paused_seconds = this.pausedSeconds;
    this.activity.ended_at = nowIso;
    this.activity.status = "finished";
    this.activity.paused_at = null;
    this.applyMetrics(nowIso);
    return this.activity;
  }

  calculateLiveMetrics(nowIso = new Date().toISOString()): LiveActivityMetrics | null {
    if (!this.activity) return null;
    // Add the ongoing pause to a local copy of pausedSeconds — without it
    // movingSeconds keeps growing during pause and then "drops back" on
    // resume, which looks like the timer reset itself.
    let effectivePaused = this.pausedSeconds;
    if (this.activity.status === "paused" && this.pausedAt) {
      effectivePaused += Math.max(0, (Date.parse(nowIso) - Date.parse(this.pausedAt)) / 1000);
    }
    return buildMetrics(this.activity.points, this.activity.started_at, nowIso, effectivePaused);
  }

  buildUploadPayload(): LocalActivity | null {
    return this.activity ? { ...this.activity, points: [...this.activity.points] } : null;
  }

  restoreActivity(activity: LocalActivity): LocalActivity {
    this.activity = { ...activity, points: [...activity.points] };
    this.pausedAt = activity.status === "paused" ? (activity.paused_at ?? new Date().toISOString()) : null;
    // Prefer the durable accumulated-pause field. The old fallback —
    // (duration - moving) — is stale in the window after a resume but before
    // the next GPS sample (resume doesn't refresh duration/moving), so it
    // silently dropped completed pauses and inflated moving time on recovery.
    // Keep the derivation only for activities persisted before this field existed.
    this.pausedSeconds = activity.accumulated_paused_seconds ??
      Math.max(0, activity.duration_seconds - (activity.moving_duration_seconds ?? activity.duration_seconds));
    return this.activity;
  }

  getActivity(): LocalActivity | null {
    return this.activity;
  }

  resetActivity(): void {
    this.activity = null;
    this.pausedAt = null;
    this.pausedSeconds = 0;
  }

  private applyMetrics(nowIso: string) {
    if (!this.activity) return;
    const metrics = buildMetrics(this.activity.points, this.activity.started_at, nowIso, this.pausedSeconds);
    this.activity.duration_seconds = metrics.elapsedSeconds;
    this.activity.moving_duration_seconds = metrics.movingSeconds;
    this.activity.distance_m = metrics.distanceM;
    this.activity.avg_speed_kmh = metrics.avgSpeedKmh;
    this.activity.max_speed_kmh = metrics.maxSpeedKmh;
    this.activity.avg_pace_sec_km = metrics.averagePaceSecKm;
    this.activity.pause_ratio = metrics.elapsedSeconds > 0 ? 1 - metrics.movingSeconds / metrics.elapsedSeconds : 0;
    this.activity.gps_quality_estimate = metrics.gpsQualityEstimate;
    this.activity.accumulated_paused_seconds = this.pausedSeconds;
  }
}

function createId(): string {
  return `local_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
