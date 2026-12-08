from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.core.config import MAX_SCORED_CELLS_PER_ACTIVITY
from app.core.types import ActivityType, CellStatus, GpsPoint
from app.services.anti_cheat import anti_cheat_score
from app.services.loop_detection import detect_best_loop
from app.services.ownership import ZoneCellState, apply_capture, refresh_status
from app.services.pipeline import analyze_route
from app.services.privacy import cells_inside_privacy_zones
from app.services.route_cleaning import clean_route
from app.services.scoring import capture_score, capped_bonus_multiplier, production_multiplier


def route(coords: list[tuple[float, float]], step_seconds: int = 180, accuracy: float = 8) -> list[GpsPoint]:
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    return [
        GpsPoint(lat=lat, lng=lng, timestamp=start + timedelta(seconds=i * step_seconds), accuracy_m=accuracy)
        for i, (lat, lng) in enumerate(coords)
    ]


def square_route() -> list[GpsPoint]:
    return route([
        (52.5000, 13.4000),
        (52.5000, 13.4060),
        (52.5060, 13.4060),
        (52.5060, 13.4000),
        (52.5001, 13.4001),
    ])


def irregular_park_route() -> list[GpsPoint]:
    return route([
        (52.5000, 13.4000),
        (52.5015, 13.4070),
        (52.5050, 13.4095),
        (52.5090, 13.4050),
        (52.5070, 13.3980),
        (52.5020, 13.3975),
        (52.5001, 13.4001),
    ])


def tiny_loop() -> list[GpsPoint]:
    return route([
        (52.5000, 13.4000),
        (52.5000, 13.4002),
        (52.5002, 13.4002),
        (52.5002, 13.4000),
        (52.5000, 13.4000),
    ])


def figure_eight_route() -> list[GpsPoint]:
    return route([
        (52.5000, 13.4000),
        (52.5060, 13.4060),
        (52.5000, 13.4120),
        (52.5060, 13.4000),
        (52.5000, 13.4060),
        (52.5000, 13.4000),
    ])


def test_capture_score_scales_sublinearly():
    small = capture_score(10_000, ActivityType.JOG, 1.0, 1.0, 100)
    large = capture_score(100_000, ActivityType.JOG, 1.0, 1.0, 100)
    assert large > small
    assert large < small * 10


def test_decay_formula():
    assert production_multiplier(0) == 1.0
    assert production_multiplier(11.9) == 1.0
    assert production_multiplier(12) == 0.8
    assert 0.77 < production_multiplier(24) < 0.78
    assert production_multiplier(96) == 0.6
    assert production_multiplier(120) == 0.6


def test_decay_exact_12_hour_boundary_is_vulnerable():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    cell = ZoneCellState("x", "u1", now, now + timedelta(hours=12))
    assert refresh_status(cell, now + timedelta(hours=12)).status == CellStatus.VULNERABLE


def test_decay_exact_96_hour_boundary_is_decayed():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    cell = ZoneCellState("x", "u1", now, now + timedelta(hours=12))
    assert refresh_status(cell, now + timedelta(hours=96)).status == CellStatus.DECAYED


def test_ownership_neutral_protected_vulnerable_and_own_refresh():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    store: dict[str, ZoneCellState] = {}
    first = apply_capture({"a", "b"}, store, "u1", 100, now)
    assert first.neutral_cells == 2
    blocked = apply_capture({"a"}, store, "u2", 100, now + timedelta(hours=1))
    assert blocked.protected_cells_blocked == 1
    takeover = apply_capture({"a"}, store, "u2", 100, now + timedelta(hours=13))
    assert takeover.takeover_cells == 1
    refresh = apply_capture({"a"}, store, "u2", 100, now + timedelta(hours=14))
    assert refresh.refreshed_cells == 1


def test_single_gps_outlier_is_removed():
    pts = square_route()
    pts.insert(2, GpsPoint(53.0, 14.0, pts[1].timestamp + timedelta(seconds=30), accuracy_m=100))
    cleaned = clean_route(pts)
    assert cleaned.removed_outliers >= 1
    assert anti_cheat_score(cleaned) >= 70


def test_multiple_gps_outliers_are_removed_and_penalized():
    pts = square_route()
    for i in range(3):
        pts.insert(2 + i, GpsPoint(53.0 + i * 0.01, 14.0, pts[1].timestamp + timedelta(seconds=20 + i), 100))
    cleaned = clean_route(pts)
    assert cleaned.removed_outliers >= 3
    assert anti_cheat_score(cleaned) < 70


def test_outlier_does_not_create_fake_capture_area():
    pts = square_route()
    pts.insert(2, GpsPoint(53.0, 14.0, pts[1].timestamp + timedelta(seconds=20), 100))
    result = analyze_route(pts)
    assert result["zone"].is_valid
    assert result["zone"].area_m2 < 1_000_000


def test_repeated_teleport_lowers_score():
    pts = route([(52.5, 13.4), (52.7, 13.7), (52.5, 13.4), (52.7, 13.7)], 10, 5)
    cleaned = clean_route(pts)
    assert anti_cheat_score(cleaned) < 70


def test_teleport_jump_disables_capture():
    pts = route([(52.5, 13.4), (52.7, 13.7), (52.5, 13.4), (52.5001, 13.4001)], 10, 5)
    result = analyze_route(pts)
    assert result["anti_cheat_score"] < 70
    assert not result["is_capture_eligible"]


def test_speed_above_30_penalizes_activity():
    pts = route([(52.5, 13.4), (52.501, 13.401)], 5, 5)
    cleaned = clean_route(pts)
    assert cleaned.max_speed_kmh > 30
    assert anti_cheat_score(cleaned) < 70


def test_moving_duration_excludes_stationary_time():
    """[wave2-E] moving_duration_seconds must sum only the time spent actually
    moving (>= 1 km/h), not echo total elapsed time. A long standing-still gap
    between two GPS points must NOT count as moving time."""
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    pts = [
        GpsPoint(52.50, 13.40, start, accuracy_m=8),
        GpsPoint(52.51, 13.40, start + timedelta(seconds=180), accuracy_m=8),  # ~22 km/h, moving 180 s
        GpsPoint(52.51, 13.40, start + timedelta(seconds=480), accuracy_m=8),  # same spot, standing still 300 s
        GpsPoint(52.52, 13.40, start + timedelta(seconds=660), accuracy_m=8),  # ~22 km/h, moving 180 s
    ]
    cleaned = clean_route(pts)
    assert cleaned.duration_seconds == 660
    # 180 + 180 moving; the 300 s stationary gap is excluded (was 660 before).
    assert cleaned.moving_duration_seconds == 360
    assert cleaned.moving_duration_seconds < cleaned.duration_seconds


def test_pause_ratio_is_time_based_not_sampling_density():
    """[pipeline-hunt] pause_ratio must measure the fraction of TIME paused, not
    the fraction of GPS segments. The same physical run (same moving/paused
    split) sampled sparsely vs densely must yield the SAME pause_ratio; the old
    segment-count formula penalised dense sampling of a pause far more."""
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    # Sparse: move 180 s, stand still 300 s (one segment), move 180 s.
    sparse = clean_route([
        GpsPoint(52.50, 13.40, start, accuracy_m=8),
        GpsPoint(52.51, 13.40, start + timedelta(seconds=180), accuracy_m=8),
        GpsPoint(52.51, 13.40, start + timedelta(seconds=480), accuracy_m=8),
        GpsPoint(52.52, 13.40, start + timedelta(seconds=660), accuracy_m=8),
    ])
    # Dense: identical run, but the 300 s standstill is logged every 30 s.
    dense_pts = [
        GpsPoint(52.50, 13.40, start, accuracy_m=8),
        GpsPoint(52.51, 13.40, start + timedelta(seconds=180), accuracy_m=8),
    ]
    for s in range(210, 481, 30):  # same spot, every 30 s -> 10 stationary segments
        dense_pts.append(GpsPoint(52.51, 13.40, start + timedelta(seconds=s), accuracy_m=8))
    dense_pts.append(GpsPoint(52.52, 13.40, start + timedelta(seconds=660), accuracy_m=8))
    dense = clean_route(dense_pts)

    # Same total time and same moving time regardless of how the pause is sampled.
    assert sparse.duration_seconds == dense.duration_seconds == 660
    # Time-based pause ratio = 300 paused / 660 total ≈ 0.4545, sample-independent.
    assert abs(sparse.pause_ratio - dense.pause_ratio) < 0.02
    assert abs(sparse.pause_ratio - (300 / 660)) < 0.02


def test_unrealistic_speed_disables_capture():
    pts = route([(52.5, 13.4), (52.501, 13.401), (52.5, 13.401), (52.5, 13.4)], 5, 5)
    result = analyze_route(pts)
    assert result["anti_cheat_score"] < 70
    assert not result["is_capture_eligible"]


def test_low_sensor_match_reduces_score():
    cleaned = clean_route(square_route())
    assert anti_cheat_score(cleaned, sensor_match=0.0) < anti_cheat_score(cleaned, sensor_match=1.0)


def test_bad_gps_accuracy_disables_capture():
    result = analyze_route(route([(p.lat, p.lng) for p in square_route()], accuracy=80))
    assert result["anti_cheat_score"] < 70
    assert not result["is_capture_eligible"]


def test_closed_square_detects_zone_and_h3_cells():
    result = analyze_route(square_route())
    assert result["zone"].is_valid
    assert result["zone"].area_m2 > 10_000
    assert len(result["h3_cells"]) >= 1
    assert result["capture_score"] > 0


def test_running_loop_is_capture_eligible():
    result = analyze_route(square_route(), ActivityType.RUN)
    assert result["is_capture_eligible"]
    assert result["capture_score"] > 0


def test_walking_loop_is_capture_eligible():
    result = analyze_route(square_route(), ActivityType.WALK)
    assert result["is_capture_eligible"]
    assert result["capture_score"] > 0


def test_walk_below_minimum_duration_is_not_eligible():
    result = analyze_route(square_route(), ActivityType.WALK)
    short = analyze_route(route([(p.lat, p.lng) for p in square_route()], step_seconds=60), ActivityType.WALK)
    assert result["is_capture_eligible"]
    assert not short["is_capture_eligible"]


def test_open_route_does_not_detect_zone():
    zone = detect_best_loop(clean_route(route([(52.5, 13.4), (52.501, 13.401), (52.502, 13.402)])))
    assert not zone.is_valid
    assert zone.invalid_reason in {"too_few_points", "open_route"}


def test_open_a_to_b_route_not_capture_eligible():
    result = analyze_route(route([(52.5, 13.4), (52.503, 13.405), (52.506, 13.407), (52.508, 13.409)]))
    assert not result["zone"].is_valid
    assert not result["is_capture_eligible"]


def test_out_and_back_does_not_create_fake_large_zone():
    pts = route([(52.5, 13.4), (52.505, 13.405), (52.51, 13.41), (52.505, 13.405), (52.5, 13.4)])
    zone = detect_best_loop(clean_route(pts))
    assert not zone.is_valid or zone.area_m2 < 10_000


def test_out_and_back_not_capture_eligible():
    result = analyze_route(route([(52.5, 13.4), (52.505, 13.405), (52.51, 13.41), (52.505, 13.405), (52.5, 13.4)]))
    assert not result["is_capture_eligible"]


def test_near_close_hairpin_below_min_area_is_rejected():
    pts = route([(52.5, 13.4), (52.5002, 13.4002), (52.5004, 13.4000), (52.5001, 13.4001)])
    zone = detect_best_loop(clean_route(pts))
    assert not zone.is_valid


def test_irregular_valid_loop_counts():
    zone = detect_best_loop(clean_route(irregular_park_route()))
    assert zone.is_valid


def test_irregular_park_route_is_capture_eligible():
    result = analyze_route(irregular_park_route())
    assert result["is_capture_eligible"]


def test_self_intersecting_figure_eight_does_not_crash():
    zone = detect_best_loop(clean_route(figure_eight_route()))
    assert zone.is_valid or zone.invalid_reason in {"invalid_geometry", "area_too_small"}


def test_tiny_loop_below_minimum_area_is_rejected():
    zone = detect_best_loop(clean_route(tiny_loop()))
    assert not zone.is_valid
    assert zone.invalid_reason == "area_too_small"


def test_tiny_loop_not_capture_eligible():
    result = analyze_route(tiny_loop())
    assert not result["is_capture_eligible"]


def test_extremely_large_rural_loop_generates_cells_but_scoring_is_capped():
    pts = route([(52.0, 13.0), (52.0, 13.08), (52.08, 13.08), (52.08, 13.0), (52.0, 13.0)], 2400)
    result = analyze_route(pts)
    store: dict[str, ZoneCellState] = {}
    capture = apply_capture(result["h3_cells"], store, "u1", result["capture_score"])
    assert len(result["h3_cells"]) > MAX_SCORED_CELLS_PER_ACTIVITY
    assert capture.neutral_cells == MAX_SCORED_CELLS_PER_ACTIVITY


def test_privacy_zone_placeholder_marks_cells_inside_zone():
    result = analyze_route(square_route())
    hidden = cells_inside_privacy_zones(result["h3_cells"], [(52.503, 13.403, 1000)])
    assert hidden
    assert hidden.issubset(result["h3_cells"])


def test_protected_enemy_cell_capture_attempt_blocked():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    store: dict[str, ZoneCellState] = {}
    apply_capture({"a"}, store, "u1", 100, now)
    result = apply_capture({"a"}, store, "u2", 100, now + timedelta(hours=11, minutes=59))
    assert result.protected_cells_blocked == 1
    assert store["a"].owner_user_id == "u1"


def test_vulnerable_enemy_cell_capture_attempt_succeeds():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    store: dict[str, ZoneCellState] = {}
    apply_capture({"a"}, store, "u1", 100, now)
    result = apply_capture({"a"}, store, "u2", 100, now + timedelta(hours=12))
    assert result.takeover_cells == 1
    assert store["a"].owner_user_id == "u2"


def test_own_cell_refresh_extends_protection():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    store: dict[str, ZoneCellState] = {}
    apply_capture({"a"}, store, "u1", 100, now)
    before = store["a"].protected_until
    result = apply_capture({"a"}, store, "u1", 100, now + timedelta(hours=11))
    assert result.refreshed_cells == 1
    assert store["a"].protected_until > before


def test_capture_score_zero_below_anti_cheat_threshold():
    assert capture_score(100_000, ActivityType.RUN, 1.0, 1.0, 69) == 0


def test_capture_score_uses_activity_factor():
    walk = capture_score(100_000, ActivityType.WALK, 1.0, 1.0, 100)
    run = capture_score(100_000, ActivityType.RUN, 1.0, 1.0, 100)
    assert run > walk


def test_effort_modifier_is_clamped():
    low = capture_score(100_000, ActivityType.JOG, 0.1, 1.0, 100)
    floor = capture_score(100_000, ActivityType.JOG, 0.8, 1.0, 100)
    high = capture_score(100_000, ActivityType.JOG, 9.0, 1.0, 100)
    ceiling = capture_score(100_000, ActivityType.JOG, 1.15, 1.0, 100)
    assert low == floor
    assert high == ceiling


def test_claim_integrity_reduces_capture_score():
    full = capture_score(100_000, ActivityType.JOG, 1.0, 1.0, 100)
    reduced = capture_score(100_000, ActivityType.JOG, 1.0, 0.7, 100)
    assert reduced < full


def test_bonus_cap():
    assert capped_bonus_multiplier(0.15, 0.20, 0.10) == 1.30
