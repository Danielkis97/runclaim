from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.config import MAX_SCORED_CELLS_PER_ACTIVITY
from app.db.models import User, ZoneCellModel
from app.repositories.capture_event_repository import create_capture_event
from app.repositories.zone_cell_repository import get_cell, upsert_cell
from app.services.push import send_to_user
from app.services.scoring import production_multiplier


@dataclass(frozen=True)
class PersistentCaptureResult:
    neutral_cells: int = 0
    takeover_cells: int = 0
    refreshed_cells: int = 0
    protected_cells_blocked: int = 0
    private_cells: int = 0
    captured_cells: int = 0
    points_awarded: int = 0


def effective_cell_status(cell: ZoneCellModel | None, now: datetime | None = None) -> tuple[str, float]:
    now = now or datetime.now(timezone.utc)
    if not cell or not cell.owner_user_id or not cell.captured_at:
        return "neutral", 1.0
    captured_at = _aware(cell.captured_at)
    protected_until = _aware(cell.protected_until) if cell.protected_until else None
    if protected_until and now < protected_until:
        return "protected", 1.0
    hours = (now - captured_at).total_seconds() / 3600
    multiplier = production_multiplier(hours)
    return ("decayed" if hours >= 96 else "vulnerable"), multiplier


TOUCH_REFRESH_COOLDOWN = timedelta(hours=6)


def apply_persistent_capture(
    db: Session,
    cells: set[str],
    private_cells: set[str],
    user_id: str,
    activity_id: str,
    capture_score: float,
    now: datetime | None = None,
    capture_mode: str = "loop",
) -> PersistentCaptureResult:
    now = now or datetime.now(timezone.utc)
    neutral = takeover = refreshed = blocked = private = points = captured = 0
    takeover_victims: Counter[str] = Counter()
    # Touch captures are weaker: half the points payout and a shorter
    # protection window so loop mode stays the more rewarding play and
    # back-and-forth grinding can't lock down a cell forever.
    is_touch = capture_mode == "touch"
    capture_factor = 0.5 if is_touch else 1.0
    protection_hours = 6 if is_touch else 12

    # `cells` is an unordered set; sort before truncating so a route covering
    # more than MAX_SCORED_CELLS_PER_ACTIVITY always claims the SAME subset
    # (H3 ids sort stably across processes) instead of an arbitrary slice.
    for h3_cell_id in sorted(cells)[:MAX_SCORED_CELLS_PER_ACTIVITY]:
        if h3_cell_id in private_cells:
            private += 1
            cell = get_cell(db, h3_cell_id) or ZoneCellModel(h3_cell_id=h3_cell_id, status="private", base_value=1.0, current_multiplier=1.0, lifetime_owner_count=0)
            prev_owner = cell.owner_user_id  # capture BEFORE _capture mutates it
            # Only flip privacy_status on a cell the RUNNING user owns (or an
            # unowned cell they now claim). Mutating another user's cell here was
            # an IDOR: anyone could draw a privacy zone over a rival's turf and,
            # on any overlapping run, hide that rival's cell from the map.
            if not cell.owner_user_id:
                _capture(cell, user_id, activity_id, now, "private", 1.0, protection_hours)
                cell.privacy_status = "private"
                upsert_cell(db, cell)
                new_owner = user_id
            elif cell.owner_user_id == user_id:
                cell.privacy_status = "private"
                cell.updated_at = now
                upsert_cell(db, cell)
                new_owner = user_id
            else:
                # cell belongs to another user — untouched, no ownership transfer.
                new_owner = prev_owner
            # Log the ACTUAL owners. The old code hardcoded previous=None /
            # new=user_id, fabricating a "captured from nobody" record even when
            # the cell was already owned (by this user or a rival), polluting the
            # event log / data export with a transfer that never happened.
            _event(db, activity_id, user_id, h3_cell_id, prev_owner, new_owner, "private", capture_score, 0, capture_mode)
            continue
        cell = get_cell(db, h3_cell_id)
        status, multiplier = effective_cell_status(cell, now)
        previous_owner = cell.owner_user_id if cell else None

        if cell is None:
            cell = ZoneCellModel(h3_cell_id=h3_cell_id, status="neutral", base_value=1.0, current_multiplier=1.0, lifetime_owner_count=0)

        if not previous_owner:
            neutral += 1
            captured += 1
            points += _points(capture_score, 10, capture_factor)
            _capture(cell, user_id, activity_id, now, "protected", 1.0, protection_hours)
            _event(db, activity_id, user_id, h3_cell_id, None, user_id, "neutral", capture_score, _points(capture_score, 10, capture_factor), capture_mode)
        elif previous_owner == user_id:
            # Touch-mode cooldown: refreshing your own cell via touch is
            # rate-limited so a 100 m back-and-forth on the same street
            # doesn't extend the hold timer indefinitely. Loop refresh
            # keeps working without a cooldown.
            if is_touch and cell.captured_at and (now - _aware(cell.captured_at)) < TOUCH_REFRESH_COOLDOWN:
                blocked += 1
                cell.updated_at = now
                _event(db, activity_id, user_id, h3_cell_id, previous_owner, previous_owner, "blocked_cooldown", capture_score, 0, capture_mode)
            else:
                refreshed += 1
                points += _points(capture_score, 2, capture_factor)
                cell.captured_activity_id = activity_id
                refresh_hours = 1 if is_touch else 3
                cell.protected_until = max(_aware(cell.protected_until) if cell.protected_until else now, now + timedelta(hours=refresh_hours))
                cell.status = "protected"
                cell.current_multiplier = 1.0
                if is_touch:
                    cell.captured_at = now
                cell.updated_at = now
                _event(db, activity_id, user_id, h3_cell_id, previous_owner, user_id, "refresh", capture_score, _points(capture_score, 2, capture_factor), capture_mode)
        elif status == "protected":
            blocked += 1
            cell.status = status
            cell.current_multiplier = multiplier
            cell.updated_at = now
            _event(db, activity_id, user_id, h3_cell_id, previous_owner, previous_owner, "blocked_protected", capture_score, 0, capture_mode)
        else:
            takeover += 1
            captured += 1
            takeover_victims[previous_owner] += 1
            points += _points(capture_score, 15, capture_factor)
            _capture(cell, user_id, activity_id, now, "protected", 1.0, protection_hours)
            _event(db, activity_id, user_id, h3_cell_id, previous_owner, user_id, "takeover", capture_score, _points(capture_score, 15, capture_factor), capture_mode)
        upsert_cell(db, cell)

    _notify_takeover_victims(db, user_id, takeover_victims)
    return PersistentCaptureResult(neutral, takeover, refreshed, blocked, private, captured, points)


def _notify_takeover_victims(db: Session, attacker_id: str, victims: Counter[str]) -> None:
    """Sends one push per affected victim ("X took N of your cells"). Best
    effort — push delivery never blocks the analysis response."""
    if not victims:
        return
    attacker = db.get(User, attacker_id)
    attacker_name = attacker.username if attacker and not attacker.anonymous_leaderboard else "Ein Läufer"
    for victim_id, cells_taken in victims.items():
        body = f"{cells_taken} deiner Zellen wurde{'n' if cells_taken > 1 else ''} erobert."
        try:
            send_to_user(
                db,
                user_id=victim_id,
                title=f"{attacker_name} greift dein Territorium an",
                body=body,
                category="territory_attack",
                data={"attacker_id": attacker_id, "cells_taken": cells_taken},
            )
        except Exception:
            # Push delivery should never break the request.
            pass


def _capture(cell: ZoneCellModel, user_id: str, activity_id: str, now: datetime, status: str, multiplier: float, protection_hours: int = 12) -> None:
    cell.owner_user_id = user_id
    cell.captured_activity_id = activity_id
    cell.captured_at = now
    cell.protected_until = now + timedelta(hours=protection_hours)
    cell.status = status
    cell.current_multiplier = multiplier
    # privacy is owner-scoped: a new owner starts public so they don't inherit
    # the previous owner's "private" flag (the private-cell branch re-sets it
    # right after when the cell really is inside the new owner's privacy zone).
    cell.privacy_status = None
    cell.lifetime_owner_count = (cell.lifetime_owner_count or 0) + 1
    cell.updated_at = now


def _event(db: Session, activity_id: str, user_id: str, h3_cell_id: str, previous: str | None, new: str, kind: str, score: float, points: int, capture_mode: str = "loop") -> None:
    create_capture_event(db, activity_id, user_id, h3_cell_id, previous, new, kind, score, points, capture_mode)


def _points(capture_score: float, base: int, factor: float = 1.0) -> int:
    # `base` is the per-kind base (neutral 10, refresh 2, takeover 15) and
    # `factor` is a true scalar (touch mode = 0.5). They MUST stay separate: an
    # earlier version folded capture_factor into a single arg that was then
    # exact-matched against 1.0/1.5/0.2, so touch mode (0.5/0.75/0.1) matched
    # nothing and silently paid 0 instead of half.
    quality = max(0.75, min(1.25, capture_score / 100))
    return round(base * quality * factor)


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
