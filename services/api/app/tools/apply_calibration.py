from __future__ import annotations

import argparse
import json
from contextlib import contextmanager
from dataclasses import asdict
from pathlib import Path
from typing import Iterator

from app.services import anti_cheat
from app.services.anti_cheat import AntiCheatThresholds, CALIBRATION_PATH, dump_thresholds, load_thresholds
from app.tools.replay_trace import replay_trace


def apply_calibration(
    proposal_path: str | Path,
    trace_folder: str | Path = "fixtures/traces",
    manifest_path: str | Path = "fixtures/traces/beta_expected_outcomes.json",
    target_path: str | Path | None = None,
) -> dict:
    proposal = _read_proposal(proposal_path)
    proposed = AntiCheatThresholds(**proposal["thresholds"])
    current = load_thresholds()
    if asdict(proposed) == asdict(current):
        return {"action": "noop", "reason": "proposal_equals_current", "thresholds": asdict(current)}
    manifest = _read_manifest(manifest_path)
    fixtures = _list_fixtures(trace_folder, manifest)
    if not fixtures:
        return {"action": "noop", "reason": "no_fixtures_with_expected_status", "thresholds": asdict(current)}
    baseline = _score_fixtures(fixtures, current)
    candidate = _score_fixtures(fixtures, proposed)
    regressions = _find_regressions(fixtures, manifest, baseline, candidate)
    if regressions:
        return {
            "action": "rejected",
            "reason": "fixture_regression",
            "regressions": regressions,
            "baseline": baseline,
            "candidate": candidate,
        }
    written = dump_thresholds(proposed, target_path)
    return {
        "action": "applied",
        "thresholds_path": str(written),
        "thresholds": asdict(proposed),
        "baseline": baseline,
        "candidate": candidate,
    }


def _read_proposal(path: str | Path) -> dict:
    with Path(path).open("r", encoding="utf-8-sig") as handle:
        data = json.load(handle)
    if "thresholds" not in data:
        raise ValueError("proposal_missing_thresholds")
    return data


def _read_manifest(path: str | Path) -> dict[str, dict]:
    target = Path(path)
    if not target.exists():
        return {}
    with target.open("r", encoding="utf-8-sig") as handle:
        return json.load(handle)


def _list_fixtures(folder: str | Path, manifest: dict[str, dict]) -> list[Path]:
    folder_path = Path(folder)
    paths: list[Path] = []
    for path in sorted(folder_path.glob("*.json")):
        if path.name.endswith("expected_outcomes.json"):
            continue
        if path.name not in manifest:
            continue
        paths.append(path)
    return paths


def _score_fixtures(fixtures: list[Path], thresholds: AntiCheatThresholds) -> dict[str, dict]:
    results: dict[str, dict] = {}
    with _patched_default(thresholds):
        for fixture in fixtures:
            outcome = replay_trace(fixture)
            results[fixture.name] = {
                "analysis_status": outcome["analysis_status"],
                "anti_cheat_score": outcome["anti_cheat_score"],
            }
    return results


def _find_regressions(fixtures: list[Path], manifest: dict[str, dict], baseline: dict[str, dict], candidate: dict[str, dict]) -> list[dict]:
    regressions: list[dict] = []
    for fixture in fixtures:
        name = fixture.name
        expected = manifest.get(name, {}).get("expected_status")
        if expected is None:
            continue
        baseline_pass = baseline[name]["analysis_status"] == expected
        candidate_pass = candidate[name]["analysis_status"] == expected
        if baseline_pass and not candidate_pass:
            regressions.append({
                "filename": name,
                "expected": expected,
                "baseline_status": baseline[name]["analysis_status"],
                "candidate_status": candidate[name]["analysis_status"],
            })
    return regressions


@contextmanager
def _patched_default(thresholds: AntiCheatThresholds) -> Iterator[None]:
    previous = anti_cheat.DEFAULT_THRESHOLDS
    anti_cheat.DEFAULT_THRESHOLDS = thresholds
    try:
        yield
    finally:
        anti_cheat.DEFAULT_THRESHOLDS = previous


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("proposal", help="path to calibration_proposal.json")
    parser.add_argument("--trace-folder", default="fixtures/traces")
    parser.add_argument("--manifest", default="fixtures/traces/beta_expected_outcomes.json")
    parser.add_argument("--target", help=f"override target path (default: {CALIBRATION_PATH})")
    args = parser.parse_args()
    result = apply_calibration(args.proposal, args.trace_folder, args.manifest, args.target)
    print(json.dumps(result, indent=2, sort_keys=True))
    if result.get("action") == "rejected":
        raise SystemExit(2)


if __name__ == "__main__":
    main()
