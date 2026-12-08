from __future__ import annotations

from collections import defaultdict
from datetime import datetime, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, LeaderboardEntryModel, PointEventModel, SeasonModel, User, ZoneCellModel
from app.services.seasons import get_or_create_current_season

WALKING_TYPES = {"walk", "power_walk"}
RUNNING_TYPES = {"jog", "run"}


def leaderboard_buckets(activity_type: str) -> list[str]:
    return ["overall", "walking" if activity_type in WALKING_TYPES else "running"]


def create_point_events_for_activity(db: Session, activity: Activity, seasons: list[SeasonModel], activity_points: int) -> int:
    if db.query(PointEventModel).filter(PointEventModel.activity_id == activity.id).first():
        return 0
    total_added = 0
    capture_events = db.query(CaptureEventModel).filter(CaptureEventModel.activity_id == activity.id, CaptureEventModel.points_awarded > 0).all()
    for season in seasons:
        for bucket in leaderboard_buckets(activity.type):
            for event in capture_events:
                source = "takeover" if event.capture_type == "takeover" else "refresh" if event.capture_type == "refresh" else "capture"
                db.add(PointEventModel(user_id=activity.user_id, activity_id=activity.id, h3_cell_id=event.h3_cell_id, season_id=season.id, leaderboard_type=bucket, source=source, points=event.points_awarded))
                total_added += event.points_awarded if season.type == "weekly" and bucket == "overall" else 0
            if activity_points > 0:
                db.add(PointEventModel(user_id=activity.user_id, activity_id=activity.id, h3_cell_id=None, season_id=season.id, leaderboard_type=bucket, source="activity", points=activity_points))
                total_added += activity_points if season.type == "weekly" and bucket == "overall" else 0
    db.flush()
    rebuild_entries_for_user(db, activity.user_id)
    return total_added


def rebuild_entries_for_user(db: Session, user_id: str) -> None:
    # Bulk-load every point event for the user ONCE, then aggregate in memory.
    # The old code issued ~8 queries per (season, leaderboard_type) pair, and the
    # number of pairs grows with account age (a new daily/weekly season each
    # period), so a long-active user triggered tens of thousands of queries on a
    # path hit by every /leaderboards GET (via award_hold_production) and analyze.
    events = (
        db.query(
            PointEventModel.season_id,
            PointEventModel.leaderboard_type,
            PointEventModel.source,
            PointEventModel.points,
            PointEventModel.activity_id,
        )
        .filter(PointEventModel.user_id == user_id)
        .all()
    )

    # cells_held_current is the user's CURRENT global cell ownership — not
    # season-scoped — so it's the same for every entry. Compute it once.
    cells_held_current = db.query(ZoneCellModel).filter(ZoneCellModel.owner_user_id == user_id).count()

    # One query for the distance of every referenced activity.
    all_activity_ids = {e.activity_id for e in events if e.activity_id is not None}
    distance_by_activity: dict[str, float] = {}
    if all_activity_ids:
        for aid, dist in db.query(Activity.id, Activity.distance_m).filter(Activity.id.in_(all_activity_ids)).all():
            distance_by_activity[aid] = dist or 0.0

    # One query for the user's existing entries (keyed for in-loop upsert).
    existing_entries = {
        (e.season_id, e.leaderboard_type): e
        for e in db.query(LeaderboardEntryModel).filter(LeaderboardEntryModel.user_id == user_id).all()
    }

    grouped: dict[tuple[int, str], list] = defaultdict(list)
    for e in events:
        grouped[(e.season_id, e.leaderboard_type)].append(e)

    capture_sources = {"capture", "takeover", "refresh"}
    now = datetime.now(timezone.utc)
    for (season_id, leaderboard_type), evs in grouped.items():
        activity_ids = {e.activity_id for e in evs if e.activity_id is not None}
        entry = existing_entries.get((season_id, leaderboard_type))
        if entry is None:
            entry = LeaderboardEntryModel(user_id=user_id, season_id=season_id, leaderboard_type=leaderboard_type)
            db.add(entry)
        entry.points_total = int(sum(e.points or 0 for e in evs))
        entry.capture_points = int(sum(e.points or 0 for e in evs if e.source in capture_sources))
        entry.hold_points = int(sum(e.points or 0 for e in evs if e.source == "hold_production"))
        entry.activity_points = int(sum(e.points or 0 for e in evs if e.source == "activity"))
        entry.cells_captured = sum(1 for e in evs if e.source in ("capture", "takeover"))
        entry.cells_taken_over = sum(1 for e in evs if e.source == "takeover")
        entry.cells_held_current = cells_held_current
        entry.distance_m = float(sum(distance_by_activity.get(aid, 0.0) for aid in activity_ids))
        entry.activity_count = len(activity_ids)
        entry.updated_at = now
    db.flush()
    _rerank(db)


def get_rank(db: Session, user_id: str, season: SeasonModel, leaderboard_type: str = "overall") -> int | None:
    entry = db.query(LeaderboardEntryModel).filter_by(user_id=user_id, season_id=season.id, leaderboard_type=leaderboard_type).first()
    return entry.rank if entry else None


def leaderboard_response(db: Session, kind: str, user_id: str = "dev-user", limit: int = 50, offset: int = 0, friends_only: bool = False) -> dict:
    season_type, board_type = _resolve_kind(kind)
    season = get_or_create_current_season(db, season_type)
    query = (
        db.query(LeaderboardEntryModel, User)
        .join(User, User.id == LeaderboardEntryModel.user_id)
        .filter(LeaderboardEntryModel.season_id == season.id, LeaderboardEntryModel.leaderboard_type == board_type)
    )
    scope: set[str] | None = None
    if friends_only:
        from app.services.friends import accepted_friend_ids
        scope = accepted_friend_ids(db, user_id) | {user_id}
        query = query.filter(LeaderboardEntryModel.user_id.in_(scope))
    entries = (
        query.order_by(LeaderboardEntryModel.points_total.desc(), LeaderboardEntryModel.updated_at.asc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return {
        "leaderboard_type": kind,
        "scope": "friends" if friends_only else "global",
        "season": {"id": str(season.id), "name": season.name, "type": season.type, "starts_at": season.starts_at.isoformat(), "ends_at": season.ends_at.isoformat()},
        "entries": [_entry(row, user, rank=offset + idx + 1, viewer_id=user_id) for idx, (row, user) in enumerate(entries)],
        # Rank "me" within the SAME scope as the entries — otherwise a friends
        # board shows the user at, say, position 2 in the list but reports their
        # global rank (#500) on the "me" card.
        "me": _me(db, season, board_type, user_id, scope),
    }


def _resolve_kind(kind: str) -> tuple[str, str]:
    if kind in {"walking", "running"}:
        return "weekly", kind
    return kind, "overall"


def _entry(row: LeaderboardEntryModel, user: User, rank: int, viewer_id: str | None = None) -> dict:
    row.rank = rank
    is_self = viewer_id is not None and row.user_id == viewer_id
    # Users that opted into anonymous_leaderboard show up as "runner-<8 chars of
    # id>" to everyone else, while still letting us paint per-user colours.
    if user.anonymous_leaderboard:
        public_name = f"runner-{row.user_id[:8]}"
    else:
        public_name = user.username or row.user_id
    # Don't leak an anonymous user's FULL id to other viewers — it would let them
    # cross-reference the anonymized entry against profile / cell-ownership /
    # activity endpoints and de-anonymise the user. The 8-char prefix (already in
    # the public name) is enough for client-side colouring and is not queryable.
    # The viewer's own id is kept so the client can still highlight "you".
    public_user_id = row.user_id if (not user.anonymous_leaderboard or is_self) else row.user_id[:8]
    return {
        "rank": rank,
        "user_id": public_user_id,
        "username": public_name,
        "is_anonymous": bool(user.anonymous_leaderboard),
        "points_total": row.points_total,
        "capture_points": row.capture_points,
        "hold_points": row.hold_points,
        "activity_points": row.activity_points,
        "cells_captured": row.cells_captured,
        "cells_held_current": row.cells_held_current,
        "distance_m": row.distance_m,
        "activity_count": row.activity_count,
    }


def _me(db: Session, season: SeasonModel, board_type: str, user_id: str, scope: set[str] | None = None) -> dict | None:
    q = db.query(LeaderboardEntryModel).filter_by(season_id=season.id, leaderboard_type=board_type)
    if scope is not None:
        # Same scope as the entries query so the "me" rank is consistent with
        # the friends list (rank within friends, not the global board).
        q = q.filter(LeaderboardEntryModel.user_id.in_(scope))
    ordered = q.order_by(LeaderboardEntryModel.points_total.desc(), LeaderboardEntryModel.updated_at.asc()).all()
    for idx, entry in enumerate(ordered, start=1):
        if entry.user_id == user_id:
            return {"rank": idx, "points_total": entry.points_total}
    return None


def _rerank(db: Session) -> None:
    keys = db.query(LeaderboardEntryModel.season_id, LeaderboardEntryModel.leaderboard_type).distinct().all()
    for season_id, board in keys:
        rows = db.query(LeaderboardEntryModel).filter_by(season_id=season_id, leaderboard_type=board).order_by(LeaderboardEntryModel.points_total.desc(), LeaderboardEntryModel.updated_at.asc()).all()
        for idx, row in enumerate(rows, start=1):
            row.rank = idx
