from __future__ import annotations

from sqlalchemy.orm import Session

from app.db.models import CaptureEventModel


def create_capture_event(
    db: Session,
    activity_id: str,
    user_id: str,
    h3_cell_id: str,
    previous_owner_id: str | None,
    new_owner_id: str,
    capture_type: str,
    capture_score: float,
    points_awarded: int,
    capture_mode: str = "loop",
) -> CaptureEventModel:
    event = CaptureEventModel(
        activity_id=activity_id,
        user_id=user_id,
        h3_cell_id=h3_cell_id,
        previous_owner_id=previous_owner_id,
        new_owner_id=new_owner_id,
        capture_type=capture_type,
        capture_score=capture_score,
        points_awarded=points_awarded,
        capture_mode=capture_mode,
    )
    db.add(event)
    db.flush()
    return event
