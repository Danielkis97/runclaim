from __future__ import annotations

import json
from dataclasses import asdict, dataclass, fields
from pathlib import Path

from app.core.types import CleanedRoute
from app.services.geo import haversine_m


@dataclass(frozen=True)
class AntiCheatThresholds:
    target_gps_quality: float = 80.0
    gps_quality_penalty_per_point: float = 0.5
    penalty_per_outlier: float = 8.0
    low_gps_quality_threshold: float = 40.0
    low_gps_quality_penalty: float = 20.0
    outlier_count_threshold: int = 3
    outlier_count_penalty: float = 20.0
    hard_speed_kmh: float = 30.0
    hard_speed_penalty: float = 35.0
    soft_speed_kmh: float = 25.0
    soft_speed_penalty: float = 15.0
    pause_ratio_threshold: float = 0.3
    pause_ratio_penalty_per_unit: float = 50.0
    sensor_mismatch_penalty: float = 20.0
    device_risk_penalty: float = 15.0
    teleport_distance_m: float = 200.0
    teleport_time_s: float = 30.0
    teleport_penalty_per_event: float = 15.0


CALIBRATION_PATH = Path(__file__).resolve().parent.parent.parent.parent / "calibration" / "anti_cheat_thresholds.json"


def load_thresholds(path: Path | str | None = None) -> AntiCheatThresholds:
    candidate = Path(path) if path else CALIBRATION_PATH
    if not candidate.exists():
        return AntiCheatThresholds()
    data = json.loads(candidate.read_text(encoding="utf-8"))
    known = {f.name for f in fields(AntiCheatThresholds)}
    cleaned = {k: v for k, v in data.items() if k in known}
    return AntiCheatThresholds(**cleaned)


def dump_thresholds(thresholds: AntiCheatThresholds, path: Path | str | None = None) -> Path:
    target = Path(path) if path else CALIBRATION_PATH
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(asdict(thresholds), indent=2, sort_keys=True), encoding="utf-8")
    return target


DEFAULT_THRESHOLDS = load_thresholds()


def anti_cheat_score(route: CleanedRoute, sensor_match: float = 1.0, device_risk: float = 0.0, thresholds: AntiCheatThresholds | None = None) -> int:
    t = thresholds or DEFAULT_THRESHOLDS
    score = 100.0
    score -= max(0.0, t.target_gps_quality - route.gps_quality_score) * t.gps_quality_penalty_per_point
    score -= route.removed_outliers * t.penalty_per_outlier
    if route.gps_quality_score <= t.low_gps_quality_threshold:
        score -= t.low_gps_quality_penalty
    if route.removed_outliers >= t.outlier_count_threshold:
        score -= t.outlier_count_penalty
    if route.max_speed_kmh > t.hard_speed_kmh:
        score -= t.hard_speed_penalty
    elif route.max_speed_kmh > t.soft_speed_kmh:
        score -= t.soft_speed_penalty
    score -= max(0.0, route.pause_ratio - t.pause_ratio_threshold) * t.pause_ratio_penalty_per_unit
    score -= max(0.0, 1 - sensor_match) * t.sensor_mismatch_penalty
    score -= max(0.0, min(1, device_risk)) * t.device_risk_penalty
    score -= _teleport_penalty(route, t)
    return int(max(0, min(100, round(score))))


def _teleport_penalty(route: CleanedRoute, thresholds: AntiCheatThresholds) -> float:
    penalty = 0.0
    for prev, cur in zip(route.points, route.points[1:]):
        dt = max((cur.timestamp - prev.timestamp).total_seconds(), 1)
        if haversine_m(prev, cur) > thresholds.teleport_distance_m and dt < thresholds.teleport_time_s:
            penalty += thresholds.teleport_penalty_per_event
    return penalty
