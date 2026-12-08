from __future__ import annotations

from datetime import datetime

from sqlalchemy.orm import Session

from app.db.models import ZoneCellModel


def get_cell(db: Session, h3_cell_id: str) -> ZoneCellModel | None:
    return db.get(ZoneCellModel, h3_cell_id)


def upsert_cell(db: Session, cell: ZoneCellModel) -> ZoneCellModel:
    merged = db.merge(cell)
    db.flush()
    return merged


def list_cells(db: Session) -> list[ZoneCellModel]:
    return db.query(ZoneCellModel).all()


def cells_in_bbox(
    db: Session,
    min_lat: float,
    max_lat: float,
    min_lng: float,
    max_lng: float,
    limit: int,
) -> list[ZoneCellModel]:
    """Cells whose centre falls inside the bbox, filtered + capped in SQL on the
    (lat, lng) index — instead of loading every cell and filtering in Python."""
    return (
        db.query(ZoneCellModel)
        .filter(
            ZoneCellModel.lat >= min_lat,
            ZoneCellModel.lat <= max_lat,
            ZoneCellModel.lng >= min_lng,
            ZoneCellModel.lng <= max_lng,
        )
        .limit(limit)
        .all()
    )


def touch_cell_status(cell: ZoneCellModel, status: str, multiplier: float, now: datetime) -> None:
    cell.status = status
    cell.current_multiplier = multiplier
    cell.updated_at = now
