from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from app.core.config import MAX_SCORED_CELLS_PER_ACTIVITY
from app.core.types import CellStatus
from app.services.scoring import production_multiplier


@dataclass
class ZoneCellState:
    h3_cell_id: str
    owner_user_id: str | None = None
    captured_at: datetime | None = None
    protected_until: datetime | None = None
    status: CellStatus = CellStatus.NEUTRAL
    base_value: float = 1.0
    lifetime_owner_count: int = 0


@dataclass(frozen=True)
class CaptureResult:
    neutral_cells: int
    takeover_cells: int
    refreshed_cells: int
    protected_cells_blocked: int
    captured_cells: list[str]
    points_awarded: int


def refresh_status(cell: ZoneCellState, now: datetime) -> ZoneCellState:
    if cell.owner_user_id is None or cell.captured_at is None:
        cell.status = CellStatus.NEUTRAL
    elif cell.protected_until and now < cell.protected_until:
        cell.status = CellStatus.PROTECTED
    elif production_multiplier((now - cell.captured_at).total_seconds() / 3600) <= 0.60:
        cell.status = CellStatus.DECAYED
    else:
        cell.status = CellStatus.VULNERABLE
    return cell


def apply_capture(
    cells: set[str],
    store: dict[str, ZoneCellState],
    user_id: str,
    capture_score: float,
    now: datetime | None = None,
) -> CaptureResult:
    now = now or datetime.now(timezone.utc)
    neutral = takeover = refreshed = blocked = 0
    captured: list[str] = []

    for h3_cell in list(cells)[:MAX_SCORED_CELLS_PER_ACTIVITY]:
        cell = refresh_status(store.get(h3_cell, ZoneCellState(h3_cell)), now)
        if cell.owner_user_id is None:
            neutral += 1
            _capture(cell, user_id, now)
            captured.append(h3_cell)
        elif cell.owner_user_id == user_id:
            refreshed += 1
            cell.protected_until = max(cell.protected_until or now, now + timedelta(hours=3))
        elif cell.status == CellStatus.PROTECTED:
            blocked += 1
        else:
            takeover += 1
            _capture(cell, user_id, now)
            captured.append(h3_cell)
        store[h3_cell] = cell

    points = round((neutral * 1.0 + takeover * 1.5 + refreshed * 0.2) * max(1, capture_score / 100))
    return CaptureResult(neutral, takeover, refreshed, blocked, captured, points)


def _capture(cell: ZoneCellState, user_id: str, now: datetime) -> None:
    cell.owner_user_id = user_id
    cell.captured_at = now
    cell.protected_until = now + timedelta(hours=12)
    cell.status = CellStatus.PROTECTED
    cell.lifetime_owner_count += 1
