from __future__ import annotations

import json
from dataclasses import asdict
from pathlib import Path

import pytest

from app.services.anti_cheat import (
    AntiCheatThresholds,
    DEFAULT_THRESHOLDS,
    anti_cheat_score,
    dump_thresholds,
    load_thresholds,
)
from app.tools.apply_calibration import apply_calibration
from app.tools.generate_beta_report import generate_beta_report
from app.tools.replay_trace import replay_trace
from app.tools.summarize_beta_runs import propose_calibration, summarize_beta_runs

FIXTURE_FOLDER = Path("fixtures/traces")
FIXTURE_MANIFEST = FIXTURE_FOLDER / "beta_expected_outcomes.json"


def _baseline_thresholds() -> AntiCheatThresholds:
    return AntiCheatThresholds()


def test_load_thresholds_returns_defaults_without_file(tmp_path):
    assert load_thresholds(tmp_path / "missing.json") == _baseline_thresholds()


def test_dump_and_load_round_trip(tmp_path):
    target = tmp_path / "t.json"
    custom = AntiCheatThresholds(low_gps_quality_penalty=18.0)
    dump_thresholds(custom, target)
    loaded = load_thresholds(target)
    assert loaded.low_gps_quality_penalty == 18.0
    assert loaded == custom


def test_load_thresholds_ignores_unknown_keys(tmp_path):
    target = tmp_path / "t.json"
    target.write_text(json.dumps({"low_gps_quality_penalty": 17.5, "garbage": 1}), encoding="utf-8")
    loaded = load_thresholds(target)
    assert loaded.low_gps_quality_penalty == 17.5


def test_anti_cheat_score_uses_default_thresholds_when_not_overridden():
    from datetime import datetime, timedelta, timezone

    from app.core.types import GpsPoint
    from app.services.route_cleaning import clean_route

    points = [
        GpsPoint(lat=52.5 + i * 0.0005, lng=13.4 + i * 0.0005, timestamp=datetime(2026, 1, 1, tzinfo=timezone.utc) + timedelta(seconds=i * 180), accuracy_m=8)
        for i in range(8)
    ]
    route = clean_route(points)
    assert anti_cheat_score(route) == anti_cheat_score(route, thresholds=_baseline_thresholds())


def test_propose_calibration_no_evidence_keeps_defaults():
    proposal = propose_calibration(rows=[])
    assert proposal["changed_fields"] == []
    assert AntiCheatThresholds(**proposal["thresholds"]) == _baseline_thresholds()
    assert proposal["evidence"]["applied_scale"] == 1.0


def test_propose_calibration_too_strict_relaxes_penalties():
    rows = [
        {"filename": f"a{i}.json", "expected_status": "valid_capture", "analysis_status": "invalid_for_capture", "anti_cheat_score": 60}
        for i in range(3)
    ]
    proposal = propose_calibration(rows)
    assert proposal["evidence"]["too_strict_count"] == 3
    assert "low_gps_quality_penalty" in proposal["changed_fields"]
    new = AntiCheatThresholds(**proposal["thresholds"])
    base = _baseline_thresholds()
    assert new.low_gps_quality_penalty < base.low_gps_quality_penalty
    assert new.low_gps_quality_penalty >= base.low_gps_quality_penalty * 0.94


def test_propose_calibration_does_not_auto_tighten_on_invalid_to_valid_mismatch():
    rows = [
        {"filename": f"b{i}.json", "expected_status": "invalid_for_capture", "analysis_status": "valid_capture", "anti_cheat_score": 80, "zone_detected": True}
        for i in range(3)
    ]
    proposal = propose_calibration(rows)
    assert proposal["changed_fields"] == []
    new = AntiCheatThresholds(**proposal["thresholds"])
    assert new == _baseline_thresholds()


def test_propose_calibration_ignores_non_anti_cheat_mismatches():
    rows = [
        {"filename": f"l{i}.json", "expected_status": "valid_capture", "analysis_status": "valid_activity_no_capture", "zone_detected": False, "anti_cheat_score": 100}
        for i in range(5)
    ]
    proposal = propose_calibration(rows)
    assert proposal["changed_fields"] == []
    assert proposal["evidence"]["too_strict_count"] == 0


def test_propose_calibration_below_min_samples_keeps_defaults():
    rows = [
        {"filename": "a.json", "expected_status": "valid_capture", "analysis_status": "invalid_for_capture", "anti_cheat_score": 60}
    ]
    proposal = propose_calibration(rows, min_samples=3)
    assert proposal["changed_fields"] == []


def test_summarize_beta_runs_apply_calibration_writes_proposal(tmp_path):
    out = tmp_path / "reports"
    generate_beta_report(FIXTURE_FOLDER, FIXTURE_MANIFEST, out)
    summary = summarize_beta_runs(out)
    assert summary["trace_count"] > 0
    proposal = propose_calibration([])
    (out / "calibration_proposal.json").write_text(json.dumps(proposal, indent=2), encoding="utf-8")
    assert (out / "calibration_proposal.json").exists()


def test_apply_calibration_noop_when_proposal_equals_current(tmp_path):
    proposal_path = tmp_path / "proposal.json"
    proposal_path.write_text(json.dumps({"thresholds": asdict(_baseline_thresholds())}), encoding="utf-8")
    target = tmp_path / "thresholds.json"
    result = apply_calibration(proposal_path, FIXTURE_FOLDER, FIXTURE_MANIFEST, target)
    assert result["action"] == "noop"
    assert not target.exists()


def test_apply_calibration_applies_safe_proposal(tmp_path):
    base = _baseline_thresholds()
    relaxed = AntiCheatThresholds(low_gps_quality_penalty=base.low_gps_quality_penalty * 0.98)
    proposal_path = tmp_path / "proposal.json"
    proposal_path.write_text(json.dumps({"thresholds": asdict(relaxed)}), encoding="utf-8")
    target = tmp_path / "thresholds.json"
    result = apply_calibration(proposal_path, FIXTURE_FOLDER, FIXTURE_MANIFEST, target)
    assert result["action"] == "applied"
    assert target.exists()
    written = load_thresholds(target)
    assert written.low_gps_quality_penalty == pytest.approx(relaxed.low_gps_quality_penalty)


def test_apply_calibration_rejects_proposal_that_breaks_fixtures(tmp_path):
    base = _baseline_thresholds()
    extreme = AntiCheatThresholds(
        hard_speed_kmh=base.hard_speed_kmh * 0.1,
        soft_speed_kmh=base.soft_speed_kmh * 0.1,
        hard_speed_penalty=200.0,
        soft_speed_penalty=200.0,
        low_gps_quality_penalty=200.0,
        outlier_count_penalty=200.0,
    )
    proposal_path = tmp_path / "proposal.json"
    proposal_path.write_text(json.dumps({"thresholds": asdict(extreme)}), encoding="utf-8")
    target = tmp_path / "thresholds.json"
    result = apply_calibration(proposal_path, FIXTURE_FOLDER, FIXTURE_MANIFEST, target)
    assert result["action"] == "rejected"
    assert result["regressions"]
    assert not target.exists()


def test_fixture_scores_are_stable_at_known_values():
    expected = {
        "bad_gps_invalid.json": "invalid_for_capture",
        "closed_loop_valid.json": "valid_capture",
        "open_route_no_capture.json": "valid_activity_no_capture",
    }
    for name, expected_status in expected.items():
        outcome = replay_trace(FIXTURE_FOLDER / name)
        assert outcome["analysis_status"] == expected_status, f"{name} drifted to {outcome['analysis_status']}"
        assert 0 <= outcome["anti_cheat_score"] <= 100


def test_default_thresholds_global_is_dataclass_instance():
    assert isinstance(DEFAULT_THRESHOLDS, AntiCheatThresholds)
