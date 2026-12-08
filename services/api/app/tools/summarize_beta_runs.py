from __future__ import annotations

import argparse
import json
from collections import Counter
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean
from typing import Any

from app.services.anti_cheat import AntiCheatThresholds

DEFAULT_OUTPUT_DIR = Path("artifacts/beta_runs/reports")
MAX_THRESHOLD_DELTA_RATIO = 0.05


def summarize_beta_runs(report_folder: str | Path, issue_manifest_path: str | Path | None = None, output_dir: str | Path | None = None) -> dict:
    folder = Path(report_folder)
    issues = _load_json(issue_manifest_path) if issue_manifest_path else {}
    rows, invalid_reports = _load_rows(folder)
    issue_category_counts = Counter()
    issue_severity_counts = Counter()
    for row in rows:
        issue = issues.get(row.get("filename"), {})
        if issue.get("issue_category"):
            issue_category_counts[issue["issue_category"]] += 1
        if issue.get("severity"):
            issue_severity_counts[issue["severity"]] += 1
    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "report_folder": str(folder),
        "report_count": len([path for path in folder.glob("*.json") if path.name != "beta_summary.json" and not path.name.endswith("_issues.json")]) - invalid_reports,
        "invalid_report_count": invalid_reports,
        "trace_count": len(rows),
        "status_counts": dict(Counter(row.get("analysis_status") for row in rows if row.get("analysis_status"))),
        "error_count": sum(1 for row in rows if row.get("error")),
        "expected_pass_count": sum(1 for row in rows if row.get("pass") is True),
        "expected_fail_count": sum(1 for row in rows if row.get("pass") is False),
        "issue_category_counts": dict(issue_category_counts),
        "issue_severity_counts": dict(issue_severity_counts),
        "average_anti_cheat_score": _avg(rows, "anti_cheat_score"),
        "average_backend_distance_m": _avg(rows, "backend_distance_m"),
        "average_point_count": _avg(rows, "point_count"),
        "average_h3_cell_count": _avg(rows, "h3_cell_count"),
        "failed_traces": [row["filename"] for row in rows if row.get("pass") is False or row.get("error")],
        "manual_review_traces": [row["filename"] for row in rows if row.get("pass") is None or row.get("error")],
        "calibration_candidates": calibration_candidates(rows),
    }
    out = Path(output_dir) if output_dir else folder
    out.mkdir(parents=True, exist_ok=True)
    (out / "beta_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    (out / "beta_summary.md").write_text(_markdown(summary), encoding="utf-8")
    return summary


def calibration_candidates(rows: list[dict]) -> list[dict]:
    candidates = []
    for row in rows:
        suspected = _suspected_area(row)
        if not suspected:
            continue
        candidates.append({
            "filename": row.get("filename"),
            "expected": row.get("expected_status"),
            "actual": row.get("analysis_status"),
            "anti_cheat_score": row.get("anti_cheat_score"),
            "zone_detected": row.get("zone_detected"),
            "area_m2": row.get("area_m2"),
            "point_count": row.get("point_count"),
            "suspected_area": suspected,
        })
    return candidates


def _suspected_area(row: dict) -> str | None:
    expected = row.get("expected_status")
    actual = row.get("analysis_status")
    score = row.get("anti_cheat_score")
    if expected and actual and expected != actual:
        if actual == "invalid_for_capture":
            return "anti_cheat"
        if expected == "valid_capture" and not row.get("zone_detected"):
            return "loop_detection"
        return "unknown"
    if isinstance(score, (int, float)) and 65 <= score <= 75:
        return "anti_cheat"
    if expected == "valid_capture" and row.get("zone_detected") is False:
        return "loop_detection"
    if row.get("area_m2", 0) and row.get("area_m2", 0) > 2_000_000:
        return "GPS_cleaning"
    preview = row.get("app_preview_distance_m")
    backend = row.get("backend_distance_m")
    if isinstance(preview, (int, float)) and isinstance(backend, (int, float)) and backend > 0 and abs(preview - backend) / backend > 0.25:
        return "background_tracking"
    return None


SCALABLE_FIELDS = ("low_gps_quality_penalty", "outlier_count_penalty", "pause_ratio_penalty_per_unit", "soft_speed_penalty")


def propose_calibration(rows: list[dict], base: AntiCheatThresholds | None = None, min_samples: int = 3) -> dict:
    current = base or AntiCheatThresholds()
    anti_cheat_rows = [r for r in rows if _suspected_area(r) == "anti_cheat"]
    too_strict = [r for r in anti_cheat_rows if r.get("expected_status") == "valid_capture" and r.get("analysis_status") == "invalid_for_capture"]
    scale = 1.0
    if len(too_strict) >= min_samples:
        scale *= 1.0 - MAX_THRESHOLD_DELTA_RATIO
    data = asdict(current)
    changed: list[str] = []
    if scale != 1.0:
        for key in SCALABLE_FIELDS:
            new_value = round(data[key] * scale, 4)
            if new_value != data[key]:
                data[key] = new_value
                changed.append(key)
    return {
        "thresholds": data,
        "evidence": {
            "anti_cheat_candidate_count": len(anti_cheat_rows),
            "too_strict_count": len(too_strict),
            "min_samples_required": min_samples,
            "applied_scale": scale,
            "note": "Only too_strict (false-negative captures) is auto-relaxed. Tightening must be done manually because invalid->valid mismatches can stem from loop detection, minimums, or background-tracking issues, not anti-cheat.",
        },
        "changed_fields": changed,
    }


def _load_rows(folder: Path) -> tuple[list[dict], int]:
    rows: list[dict] = []
    invalid = 0
    for path in sorted(folder.glob("*.json")):
        if path.name in {"beta_summary.json"} or path.name.endswith("_issues.json"):
            continue
        try:
            data = _load_json(path)
            rows.extend(data.get("rows", []))
        except Exception:
            invalid += 1
    return rows, invalid


def _load_json(path: str | Path) -> Any:
    with Path(path).open("r", encoding="utf-8") as handle:
        return json.load(handle)


def _avg(rows: list[dict], key: str) -> float:
    values = [row[key] for row in rows if isinstance(row.get(key), (int, float))]
    return round(mean(values), 2) if values else 0.0


def _markdown(summary: dict) -> str:
    lines = [
        "# RunClaim Beta Summary",
        "",
        f"Reports: {summary['report_count']} | Traces: {summary['trace_count']} | Errors: {summary['error_count']}",
        f"Expected pass: {summary['expected_pass_count']} | Expected fail: {summary['expected_fail_count']}",
        "",
        "## Status Counts",
    ]
    for status, count in summary["status_counts"].items():
        lines.append(f"- {status}: {count}")
    lines.append("")
    lines.append("## Calibration Candidates")
    for item in summary["calibration_candidates"]:
        lines.append(f"- {item['filename']}: {item['suspected_area']} ({item['expected']} -> {item['actual']})")
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("report_folder")
    parser.add_argument("--issues")
    parser.add_argument("--output-dir")
    parser.add_argument("--apply-calibration", action="store_true", help="write calibration_proposal.json next to summary")
    args = parser.parse_args()
    summary = summarize_beta_runs(args.report_folder, args.issues, args.output_dir)
    print(_markdown(summary))
    if args.apply_calibration:
        out = Path(args.output_dir) if args.output_dir else Path(args.report_folder)
        rows, _ = _load_rows(Path(args.report_folder))
        proposal = propose_calibration(rows)
        out.mkdir(parents=True, exist_ok=True)
        (out / "calibration_proposal.json").write_text(json.dumps(proposal, indent=2, sort_keys=True), encoding="utf-8")
        print(json.dumps({"proposal_written": str(out / "calibration_proposal.json"), "changed_fields": proposal["changed_fields"], "evidence": proposal["evidence"]}, indent=2))


if __name__ == "__main__":
    main()
