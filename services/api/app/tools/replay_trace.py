from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

from fastapi.testclient import TestClient

from app.core.types import ActivityType, GpsPoint
from app.main import app
from app.schemas.activity import AnalyzeActivityRequest
from app.services.analysis_debug_report import build_debug_report
from app.services.pipeline import analyze_route


def load_trace(path: str | Path) -> dict:
    with Path(path).open("r", encoding="utf-8") as handle:
        trace = json.load(handle)
    if "activity" not in trace:
        raise ValueError("trace_missing_activity")
    return trace


def replay_trace(path: str | Path, persist: bool = False, debug: bool = False) -> dict:
    trace = load_trace(path)
    activity = trace["activity"]
    request = AnalyzeActivityRequest.model_validate(activity)
    points = [_point(point) for point in request.points]
    if persist:
        os.environ["ALLOW_DEV_USER_FALLBACK"] = "true"
        response = TestClient(app).post("/activities/analyze", json=activity)
        summary = response.json()
    else:
        result = analyze_route(points, request.type)
        route = result["route"]
        zone = result["zone"]
        summary = {
            "analysis_status": _status(result),
            "backend_distance_m": route.distance_m,
            "anti_cheat_score": result["anti_cheat_score"],
            "anti_cheat_label": build_debug_report(points, request.type)["anti_cheat_label"],
            "zone_detected": bool(zone.polygon_lng_lat),
            "area_m2": zone.area_m2,
            "h3_cell_count": len(result["h3_cells"]),
            "capture_score": result["capture_score"],
            "warnings": [],
        }
    if debug:
        summary["debug_report"] = build_debug_report(points, request.type)
    return summary


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("trace")
    parser.add_argument("--persist", action="store_true")
    parser.add_argument("--debug", action="store_true")
    args = parser.parse_args()
    print(json.dumps(replay_trace(args.trace, persist=args.persist, debug=args.debug), indent=2))


def _point(point) -> GpsPoint:
    return GpsPoint(
        lat=point.lat,
        lng=point.lng,
        timestamp=point.timestamp,
        accuracy_m=point.accuracy_m or 999,
        altitude_m=point.altitude_m,
        speed_mps=point.speed_mps,
        heading=point.heading,
        provider=point.provider,
    )


def _status(result: dict) -> str:
    if result["is_capture_eligible"] and result["h3_cells"]:
        return "valid_capture"
    if result["anti_cheat_score"] >= 70:
        return "valid_activity_no_capture"
    return "invalid_for_capture"


if __name__ == "__main__":
    main()
