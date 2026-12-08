"""Joint-capture credit for Group-Runs.

When a member of an active run-group captures a cell, every co-member of
the same active group who was physically inside that cell within
±CO_CAPTURE_WINDOW seconds of the capture moment gets a credit row. The
cell ownership stays single-owner (the actual capturer), no points are
duplicated — credits only show up in the co-member's stats / achievements
so the social loop is reflected without inflating the leaderboard
economy.

Capped at MAX_GROUPS × MAX_CO_MEMBERS × cap on captured cells to keep
the worst-case query cost bounded; if a group regularly exceeds the cap
we'd promote this work to a background task.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import h3
from sqlalchemy.orm import Session

from app.core.config import H3_RESOLUTION
from app.db.models import (
    Activity,
    CaptureEventModel,
    GpsPointModel,
    GroupCaptureCredit,
    RunGroup,
    RunGroupMember,
)

CO_CAPTURE_WINDOW = timedelta(seconds=60)
MAX_CO_MEMBERS = 8
MAX_CAPTURED_CELLS = 50


def credit_group_co_members(
    db: Session,
    user_id: str,
    activity_id: str,
    captured_cells: set[str],
    now: datetime | None = None,
) -> int:
    """Best-effort: inserts a GroupCaptureCredit row for every (capture_event,
    co_member) pair where the co_member was inside the cell within the
    CO_CAPTURE_WINDOW around now. Returns the number of rows inserted.

    Never raises — co-capture is a nice-to-have, it must not break the main
    activity-analyze response."""
    if not captured_cells:
        return 0
    try:
        return _credit_inner(db, user_id, activity_id, captured_cells, now or _utcnow())
    except Exception:
        return 0


def _credit_inner(
    db: Session,
    user_id: str,
    activity_id: str,
    captured_cells: set[str],
    now: datetime,
) -> int:
    # 1) Find all active groups the capturer is currently a member of.
    active_group_ids = [
        row.id
        for row in (
            db.query(RunGroup.id)
            .join(RunGroupMember, RunGroupMember.group_id == RunGroup.id)
            .filter(
                RunGroup.status == "active",
                RunGroupMember.user_id == user_id,
                RunGroupMember.left_at.is_(None),
            )
            .all()
        )
    ]
    if not active_group_ids:
        return 0

    # 2) For each active group, collect the currently-active co-members.
    co_member_rows = (
        db.query(RunGroupMember.group_id, RunGroupMember.user_id)
        .filter(
            RunGroupMember.group_id.in_(active_group_ids),
            RunGroupMember.user_id != user_id,
            RunGroupMember.left_at.is_(None),
        )
        .all()
    )
    if not co_member_rows:
        return 0

    # group_by co_user → list[group_id]; one co-member can belong to >1 group
    co_member_groups: dict[str, list[int]] = {}
    for row in co_member_rows:
        co_member_groups.setdefault(row.user_id, []).append(row.group_id)
    co_member_ids = list(co_member_groups.keys())[:MAX_CO_MEMBERS]
    if not co_member_ids:
        return 0

    # 3) Map every captured cell to its capture_event so we can FK them.
    capped_cells = list(captured_cells)[:MAX_CAPTURED_CELLS]
    events_by_cell: dict[str, int] = {}
    for event in (
        db.query(CaptureEventModel.id, CaptureEventModel.h3_cell_id)
        .filter(
            CaptureEventModel.activity_id == activity_id,
            CaptureEventModel.user_id == user_id,
            CaptureEventModel.h3_cell_id.in_(capped_cells),
        )
        .all()
    ):
        # If multiple events for the same cell, keep the first (e.g. neutral
        # before takeover within one activity — unusual but defensive).
        events_by_cell.setdefault(event.h3_cell_id, event.id)
    if not events_by_cell:
        return 0

    # 4) For each co-member, find their currently-running activity and bulk-
    # load its GPS points; check which captured cells they were inside of
    # within the window.
    window_start = now - CO_CAPTURE_WINDOW
    window_end = now + CO_CAPTURE_WINDOW
    inserted = 0
    for co_user_id in co_member_ids:
        co_activity = (
            db.query(Activity)
            .filter(
                Activity.user_id == co_user_id,
                Activity.analysis_status != "error",
            )
            .order_by(Activity.started_at.desc())
            .first()
        )
        if co_activity is None:
            continue
        points = (
            db.query(GpsPointModel)
            .filter(
                GpsPointModel.activity_id == co_activity.id,
                GpsPointModel.timestamp >= window_start,
                GpsPointModel.timestamp <= window_end,
            )
            .all()
        )
        if not points:
            continue
        # Compute the set of cells the co-member was inside of, then
        # intersect with the capturer's captured cells.
        co_cells = {h3.latlng_to_cell(p.lat, p.lng, H3_RESOLUTION) for p in points}
        matched_cells = co_cells & set(events_by_cell.keys())
        if not matched_cells:
            continue
        # Pick the first group_id from co_member_groups[co_user_id] — when a
        # user is in multiple active groups we just attribute the credit to
        # the first one (rare edge; not worth a UI decision in MVP).
        group_id = co_member_groups[co_user_id][0]
        for cell_id in matched_cells:
            row = GroupCaptureCredit(
                capture_event_id=events_by_cell[cell_id],
                co_user_id=co_user_id,
                group_id=group_id,
                h3_cell_id=cell_id,
                credited_at=now,
            )
            db.add(row)
            inserted += 1
    if inserted > 0:
        db.commit()
    return inserted


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)
