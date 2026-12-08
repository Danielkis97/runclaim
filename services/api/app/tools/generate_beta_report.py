from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.tools.replay_trace import load_trace, replay_trace

DEFAULT_OUTPUT_DIR = Path("artifacts/beta_reports")


def generate_beta_report(trace_folder: str | Path, manifest_path: str | Path | None = None, output_dir: str | Path = DEFAULT_OUTPUT_DIR) -> dict:
    folder = Path(trace_folder)
    manifest = _load_manifest(manifest_path)
    manifest_name = Path(manifest_path).name if manifest_path else None
    rows = [
        _row_for_trace(path, manifest.get(path.name))
        for path in sorted(folder.glob("*.json"))
        if path.name != manifest_name and not path.name.endswith("expected_outcomes.json")
    ]
    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "trace_folder": str(folder),
        "total_traces": len(rows),
        "passed": sum(1 for row in rows if row.get("pass") is True),
        "failed": sum(1 for row in rows if row.get("pass") is False),
        "errors": sum(1 for row in rows if row.get("error")),
        "rows": rows,
    }
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)
    (out / "beta_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    (out / "beta_report.md").write_text(_markdown(report), encoding="utf-8")
    return report


def _row_for_trace(path: Path, expected: dict[str, Any] | None = None) -> dict:
    try:
        trace = load_trace(path)
        activity = trace["activity"]
        result = replay_trace(path)
        expected_status = expected.get("expected_status") if expected else None
        return {
            "filename": path.name,
            "platform": trace.get("platform", "unknown"),
            "activity_type": activity.get("type"),
            "point_count": len(activity.get("points", [])),
            "duration_seconds": activity.get("duration_seconds"),
            "backend_distance_m": result["backend_distance_m"],
            "analysis_status": result["analysis_status"],
            "anti_cheat_score": result["anti_cheat_score"],
            "zone_detected": result["zone_detected"],
            "area_m2": result["area_m2"],
            "h3_cell_count": result["h3_cell_count"],
            "capture_score": result["capture_score"],
            "expected_status": expected_status,
            "pass": None if expected_status is None else expected_status == result["analysis_status"],
            "notes": expected.get("notes") if expected else None,
        }
    except Exception as exc:
        return {
            "filename": path.name,
            "error": str(exc),
            "expected_status": expected.get("expected_status") if expected else None,
            "pass": False if expected else None,
        }


def _load_manifest(path: str | Path | None) -> dict[str, dict]:
    if not path:
        return {}
    with Path(path).open("r", encoding="utf-8") as handle:
        return json.load(handle)


def _markdown(report: dict) -> str:
    lines = [
        "# RunClaim Beta Report",
        "",
        f"Generated: {report['generated_at']}",
        f"Trace folder: `{report['trace_folder']}`",
        f"Total: {report['total_traces']} | Passed: {report['passed']} | Failed: {report['failed']} | Errors: {report['errors']}",
        "",
        "| File | Expected | Actual | Anti-cheat | Zone | Area m2 | H3 | Pass | Error |",
        "| --- | --- | --- | ---: | --- | ---: | ---: | --- | --- |",
    ]
    for row in report["rows"]:
        lines.append(
            f"| {row.get('filename')} | {row.get('expected_status') or ''} | {row.get('analysis_status') or ''} | "
            f"{row.get('anti_cheat_score') or ''} | {row.get('zone_detected') if 'zone_detected' in row else ''} | "
            f"{round(row.get('area_m2') or 0, 1) if 'area_m2' in row else ''} | {row.get('h3_cell_count') or ''} | "
            f"{row.get('pass')} | {row.get('error') or ''} |"
        )
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("trace_folder")
    parser.add_argument("--manifest")
    parser.add_argument("--output-dir", default=str(DEFAULT_OUTPUT_DIR))
    args = parser.parse_args()
    report = generate_beta_report(args.trace_folder, args.manifest, args.output_dir)
    print(_markdown(report))


if __name__ == "__main__":
    main()
