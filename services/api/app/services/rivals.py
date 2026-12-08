from __future__ import annotations

from datetime import datetime

import h3
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import CaptureEventModel, User, ZoneCellModel


def _display_name(user: User | None, user_id: str) -> tuple[str, bool]:
    """(username, anonymous). A rival is never the viewer, so anonymity always
    applies. Matches the leaderboard / profile alias format."""
    if user is None:
        return f"runner-{user_id[:8]}", False
    if user.anonymous_leaderboard:
        return f"runner-{user_id[:8]}", True
    return user.username or "?", False


def _later(a: datetime | None, b: datetime | None) -> datetime | None:
    if a is None:
        return b
    if b is None:
        return a
    a_cmp = a.replace(tzinfo=None) if a.tzinfo else a
    b_cmp = b.replace(tzinfo=None) if b.tzinfo else b
    return a if a_cmp >= b_cmp else b


def _aggregate(db: Session, me_id: str, only_id: str | None = None) -> dict[str, dict]:
    """counterpart_id -> {taken_from_me, taken_by_me, last}. Only takeovers.

    When *only_id* is given the queries are scoped to that single counterpart so
    the detail endpoint never aggregates across all rivals.
    """
    stats: dict[str, dict] = {}

    against_q = (
        db.query(
            CaptureEventModel.user_id,
            func.count(CaptureEventModel.id),
            func.max(CaptureEventModel.created_at),
        )
        .filter(
            CaptureEventModel.previous_owner_id == me_id,
            CaptureEventModel.capture_type == "takeover",
            CaptureEventModel.user_id != me_id,
        )
    )
    if only_id is not None:
        against_q = against_q.filter(CaptureEventModel.user_id == only_id)
    against = against_q.group_by(CaptureEventModel.user_id).all()

    for attacker_id, count, last in against:
        s = stats.setdefault(attacker_id, {"taken_from_me": 0, "taken_by_me": 0, "last": None})
        s["taken_from_me"] = int(count)
        s["last"] = _later(s["last"], last)

    byme_q = (
        db.query(
            CaptureEventModel.previous_owner_id,
            func.count(CaptureEventModel.id),
            func.max(CaptureEventModel.created_at),
        )
        .filter(
            CaptureEventModel.user_id == me_id,
            CaptureEventModel.capture_type == "takeover",
            CaptureEventModel.previous_owner_id.isnot(None),
            CaptureEventModel.previous_owner_id != me_id,
        )
    )
    if only_id is not None:
        byme_q = byme_q.filter(CaptureEventModel.previous_owner_id == only_id)
    byme = byme_q.group_by(CaptureEventModel.previous_owner_id).all()

    for victim_id, count, last in byme:
        s = stats.setdefault(victim_id, {"taken_from_me": 0, "taken_by_me": 0, "last": None})
        s["taken_by_me"] = int(count)
        s["last"] = _later(s["last"], last)

    return stats


def _summaries(db: Session, stats: dict[str, dict]) -> list[dict]:
    if not stats:
        return []
    users = {u.id: u for u in db.query(User).filter(User.id.in_(list(stats.keys()))).all()}
    out: list[dict] = []
    for cid, s in stats.items():
        name, anon = _display_name(users.get(cid), cid)
        out.append({
            "user_id": cid,
            "username": name,
            "anonymous": anon,
            "taken_from_me": s["taken_from_me"],
            "taken_by_me": s["taken_by_me"],
            "net": s["taken_by_me"] - s["taken_from_me"],
            "last_clash_at": s["last"].isoformat() if s["last"] else None,
        })
    out.sort(key=lambda r: (-r["taken_from_me"], r["net"]))
    return out


def rivals_overview(db: Session, me_id: str) -> dict:
    summaries = _summaries(db, _aggregate(db, me_id))
    candidates = [r for r in summaries if r["taken_from_me"] > 0]
    # Tie-break by most recent clash. last_clash_at is an ISO-8601 string so
    # lexicographic comparison is chronological; `or ""` makes a missing
    # timestamp lose the tie.
    nemesis = max(
        candidates,
        key=lambda r: (r["taken_from_me"], r["last_clash_at"] or ""),
        default=None,
    )
    return {"nemesis": nemesis, "rivals": summaries}


def rival_detail(db: Session, me_id: str, rival_id: str) -> dict | None:
    stats = _aggregate(db, me_id, only_id=rival_id)
    s = stats.get(rival_id)
    if s is None:
        return None
    rival = _summaries(db, {rival_id: s})[0]
    return {"rival": rival, "reclaim": _reclaim_targets(db, me_id, rival_id)}


def _reclaim_targets(db: Session, me_id: str, rival_id: str) -> dict:
    """Cells the rival took from me and STILL owns now — the chase list."""
    took = [
        row[0]
        for row in (
            db.query(CaptureEventModel.h3_cell_id)
            .filter(
                CaptureEventModel.user_id == rival_id,
                CaptureEventModel.previous_owner_id == me_id,
                CaptureEventModel.capture_type == "takeover",
            )
            .distinct()
            .all()
        )
    ]
    if not took:
        return {"cells": [], "count": 0, "center": None}
    still_held = [
        row[0]
        for row in (
            db.query(ZoneCellModel.h3_cell_id)
            .filter(ZoneCellModel.h3_cell_id.in_(took), ZoneCellModel.owner_user_id == rival_id)
            .all()
        )
    ]
    if not still_held:
        return {"cells": [], "count": 0, "center": None}
    lats: list[float] = []
    lngs: list[float] = []
    for cid in still_held:
        lat, lng = h3.cell_to_latlng(cid)
        lats.append(lat)
        lngs.append(lng)
    center = {"lat": sum(lats) / len(lats), "lng": sum(lngs) / len(lngs)}
    return {"cells": still_held, "count": len(still_held), "center": center}
