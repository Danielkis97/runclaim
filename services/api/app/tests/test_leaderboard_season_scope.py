"""A2: Season-scoped cells_captured / cells_taken_over.

Verifies that rebuild_entries_for_user counts capture-type PointEventModel
rows scoped to the specific season_id, not all-time CaptureEventModel rows.
"""
from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest

from app.db.base import Base
from app.db.models import (
    LeaderboardEntryModel,
    PointEventModel,
    SeasonModel,
    User,
    now_utc,
)
from app.db.session import SessionLocal, engine
from app.services.leaderboards import rebuild_entries_for_user


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _make_user(db, user_id: str = "u1") -> None:
    user = User(id=user_id, email=f"{user_id}@example.com", username=user_id, password_hash="x")
    db.add(user)
    db.flush()


def _make_season(db, name: str, offset_weeks: int = 0) -> SeasonModel:
    now = datetime.now(timezone.utc)
    base = now - timedelta(days=now.weekday())  # start of current week
    start = datetime(base.year, base.month, base.day, tzinfo=timezone.utc) + timedelta(weeks=offset_weeks)
    end = start + timedelta(days=7)
    season = SeasonModel(name=name, type="weekly", starts_at=start, ends_at=end, status="active")
    db.add(season)
    db.flush()
    return season


def test_cells_captured_scoped_to_season():
    """cells_captured for season A must reflect only captures in season A,
    not captures from an earlier season B."""
    with SessionLocal() as db:
        user_id = "u-season-scope"
        _make_user(db, user_id)

        season_a = _make_season(db, "Season-A", offset_weeks=0)
        season_b = _make_season(db, "Season-B", offset_weeks=-1)

        # 2 captures in season_a (one neutral→"capture", one takeover)
        db.add(PointEventModel(
            user_id=user_id, activity_id=None, h3_cell_id="cell-1",
            season_id=season_a.id, leaderboard_type="overall",
            source="capture", points=10,
        ))
        db.add(PointEventModel(
            user_id=user_id, activity_id=None, h3_cell_id="cell-2",
            season_id=season_a.id, leaderboard_type="overall",
            source="takeover", points=15,
        ))
        # 5 captures in season_b — must NOT appear in season_a's entry
        for i in range(5):
            db.add(PointEventModel(
                user_id=user_id, activity_id=None, h3_cell_id=f"old-cell-{i}",
                season_id=season_b.id, leaderboard_type="overall",
                source="capture", points=10,
            ))
        db.flush()

        rebuild_entries_for_user(db, user_id)
        db.flush()

        entry_a = db.query(LeaderboardEntryModel).filter_by(
            user_id=user_id, season_id=season_a.id, leaderboard_type="overall"
        ).first()
        entry_b = db.query(LeaderboardEntryModel).filter_by(
            user_id=user_id, season_id=season_b.id, leaderboard_type="overall"
        ).first()

        assert entry_a is not None, "LeaderboardEntry for season_a must exist"
        # Season A: 2 captures total (1 neutral + 1 takeover)
        assert entry_a.cells_captured == 2, (
            f"Expected 2 cells_captured for season_a, got {entry_a.cells_captured} "
            f"(bug: all-time count would be 7)"
        )
        # Season A: 1 takeover
        assert entry_a.cells_taken_over == 1, (
            f"Expected 1 cells_taken_over for season_a, got {entry_a.cells_taken_over}"
        )

        assert entry_b is not None, "LeaderboardEntry for season_b must exist"
        # Season B: 5 captures, 0 takeovers
        assert entry_b.cells_captured == 5, (
            f"Expected 5 cells_captured for season_b, got {entry_b.cells_captured}"
        )
        assert entry_b.cells_taken_over == 0, (
            f"Expected 0 cells_taken_over for season_b, got {entry_b.cells_taken_over}"
        )


def test_cells_captured_zero_when_no_events_in_season():
    """If a user has all-time captures but none in the queried season,
    cells_captured must be 0 — not the all-time total."""
    with SessionLocal() as db:
        user_id = "u-no-season-events"
        _make_user(db, user_id)

        season_new = _make_season(db, "New-Season", offset_weeks=0)
        season_old = _make_season(db, "Old-Season", offset_weeks=-2)

        # 3 captures only in the old season
        for i in range(3):
            db.add(PointEventModel(
                user_id=user_id, activity_id=None, h3_cell_id=f"cell-{i}",
                season_id=season_old.id, leaderboard_type="overall",
                source="capture", points=10,
            ))
        db.flush()

        rebuild_entries_for_user(db, user_id)
        db.flush()

        entry_old = db.query(LeaderboardEntryModel).filter_by(
            user_id=user_id, season_id=season_old.id, leaderboard_type="overall"
        ).first()
        # season_new has no PointEvent rows → no entry should be created for it
        entry_new = db.query(LeaderboardEntryModel).filter_by(
            user_id=user_id, season_id=season_new.id, leaderboard_type="overall"
        ).first()

        assert entry_old is not None
        assert entry_old.cells_captured == 3
        # No events in the new season → no leaderboard entry for it
        assert entry_new is None, (
            "No PointEvent rows for new season → rebuild must not create an entry for it"
        )


def test_rebuild_aggregates_all_metrics_per_season():
    """[wave4-#1] After the N+1 -> single-bulk-load + in-memory aggregation
    refactor, every per-season metric (points, capture/hold/activity points,
    cells captured/taken-over, distance, activity_count) must match the old
    per-query results."""
    from app.db.models import Activity

    with SessionLocal() as db:
        user_id = "u-agg"
        _make_user(db, user_id)
        s1 = _make_season(db, "S1", offset_weeks=0)
        s2 = _make_season(db, "S2", offset_weeks=-1)

        db.add(Activity(
            id="agg-act1", user_id=user_id, type="run",
            started_at=now_utc(), ended_at=now_utc(), duration_seconds=600,
            moving_duration_seconds=600, distance_m=1000.0, avg_speed_kmh=10,
            max_speed_kmh=12, avg_pace_sec_km=360, pause_ratio=0,
            gps_quality_score=0.9, anti_cheat_score=90, claim_integrity=1.0,
            is_valid_for_capture=True, analysis_status="valid_capture",
        ))
        db.add(Activity(
            id="agg-act2", user_id=user_id, type="run",
            started_at=now_utc(), ended_at=now_utc(), duration_seconds=600,
            moving_duration_seconds=600, distance_m=2000.0, avg_speed_kmh=10,
            max_speed_kmh=12, avg_pace_sec_km=360, pause_ratio=0,
            gps_quality_score=0.9, anti_cheat_score=90, claim_integrity=1.0,
            is_valid_for_capture=True, analysis_status="valid_capture",
        ))
        # Season 1: every source type, all on agg-act1.
        for source, points in [("capture", 10), ("takeover", 15), ("refresh", 2), ("activity", 5), ("hold_production", 3)]:
            db.add(PointEventModel(
                user_id=user_id, activity_id=("agg-act1" if source != "hold_production" else None),
                h3_cell_id="c1", season_id=s1.id, leaderboard_type="overall", source=source, points=points,
            ))
        # Season 2: one capture on agg-act2.
        db.add(PointEventModel(
            user_id=user_id, activity_id="agg-act2", h3_cell_id="c2",
            season_id=s2.id, leaderboard_type="overall", source="capture", points=20,
        ))
        db.flush()
        rebuild_entries_for_user(db, user_id)
        db.flush()

        e1 = db.query(LeaderboardEntryModel).filter_by(user_id=user_id, season_id=s1.id, leaderboard_type="overall").first()
        e2 = db.query(LeaderboardEntryModel).filter_by(user_id=user_id, season_id=s2.id, leaderboard_type="overall").first()

        assert e1.points_total == 35          # 10+15+2+5+3
        assert e1.capture_points == 27        # capture+takeover+refresh
        assert e1.hold_points == 3
        assert e1.activity_points == 5
        assert e1.cells_captured == 2         # capture + takeover
        assert e1.cells_taken_over == 1       # takeover
        assert e1.activity_count == 1         # only agg-act1, deduped
        assert e1.distance_m == 1000.0
        assert e2.points_total == 20
        assert e2.cells_captured == 1
        assert e2.distance_m == 2000.0


def test_rebuild_query_count_is_not_n_plus_1():
    """[wave4-#1] The query count must NOT scale ~8x per (season, board) pair.
    Old code issued ~8 queries per pair; the bulk version issues a handful total.
    With 8 seasons the old path was ~70+ queries; assert we stay well under."""
    from sqlalchemy import event
    from app.db.session import engine

    with SessionLocal() as db:
        user_id = "u-qc"
        _make_user(db, user_id)
        for w in range(8):
            season = _make_season(db, f"QC{w}", offset_weeks=-w)
            db.add(PointEventModel(
                user_id=user_id, activity_id=None, h3_cell_id=f"qc{w}",
                season_id=season.id, leaderboard_type="overall", source="capture", points=10,
            ))
        db.flush()

        count = {"n": 0}

        def _on_exec(conn, cursor, statement, params, context, executemany):
            count["n"] += 1

        event.listen(engine, "after_cursor_execute", _on_exec)
        try:
            rebuild_entries_for_user(db, user_id)
        finally:
            event.remove(engine, "after_cursor_execute", _on_exec)

    # New path: ~3 bulk queries + _rerank (~1 per board). Old path for 8 pairs
    # was ~8*8 + rerank ≈ 70+. 30 cleanly separates the two.
    assert count["n"] < 30, f"rebuild issued {count['n']} queries — looks like the N+1 is back"
