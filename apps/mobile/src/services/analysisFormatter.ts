import type { AnalysisResponse } from "../types/analysis";
import { formatDistance } from "../utils/distance";
import { formatPace } from "../utils/pace";

export function analysisHeadline(result: AnalysisResponse): string {
  if (result.analysis_status === "valid_capture") return "Territory captured";
  if (result.analysis_status === "valid_activity_no_capture") {
    // A valid loop whose every cell was protected / already owned / inside a
    // privacy zone reports here too — "No claimable zone" would be wrong (a zone
    // WAS detected), so surface the protection block instead.
    if (result.zone.detected && result.capture.protected_cells_blocked > 0) {
      return "Cells still protected";
    }
    return "No claimable zone";
  }
  if (result.analysis_status === "invalid_for_capture") return "Not eligible for capture";
  return "Analysis error";
}

export function analysisRows(result: AnalysisResponse): Array<[string, string]> {
  return [
    ["Status", result.analysis_status],
    ["Anti-cheat", `${result.anti_cheat.label} (${result.anti_cheat.score})`],
    ["Backend distance", formatDistance(result.backend_metrics.distance_m)],
    ["Backend avg pace", formatPace(result.backend_metrics.avg_pace_sec_km)],
    ["Zone detected", result.zone.detected ? "Yes" : "No"],
    ["Area", result.zone.area_m2 == null ? "-" : `${Math.round(result.zone.area_m2)} m²`],
    ["H3 cells", String(result.zone.cell_count)],
    ["Captured cells", String(result.capture.captured_cells)],
    ["Protected blocked", String(result.capture.protected_cells_blocked)],
    ["Capture score", result.scoring.capture_score.toFixed(1)],
    ["Instant points", String(result.scoring.instant_points)],
    ["Production/hour", result.scoring.production_preview_per_hour.toFixed(1)],
    ["Weekly points added", String(result.leaderboard.weekly_points_added)],
    ["Weekly rank", result.leaderboard.weekly_rank_after == null ? "-" : `#${result.leaderboard.weekly_rank_after}`],
  ];
}
