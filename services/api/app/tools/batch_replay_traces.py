from __future__ import annotations

import argparse
from pathlib import Path

from app.tools.replay_trace import replay_trace


def batch_replay(folder: str | Path) -> list[dict]:
    rows = []
    for path in sorted(Path(folder).glob("*.json")):
        if path.name.endswith("expected_outcomes.json"):
            continue
        result = replay_trace(path)
        expected = _expected(path)
        rows.append({
            "filename": path.name,
            "expected_status": expected,
            "actual_status": result["analysis_status"],
            "anti_cheat_score": result["anti_cheat_score"],
            "zone_detected": result["zone_detected"],
            "area_m2": result["area_m2"],
            "pass": expected is None or expected == result["analysis_status"],
        })
    return rows


def _expected(path: Path) -> str | None:
    name = path.stem
    if "invalid" in name:
        return "invalid_for_capture"
    if "no_capture" in name:
        return "valid_activity_no_capture"
    if "valid" in name:
        return "valid_capture"
    return None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("folder")
    for row in batch_replay(parser.parse_args().folder):
        print(row)


if __name__ == "__main__":
    main()
