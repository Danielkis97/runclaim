from __future__ import annotations

from sqlalchemy.orm import Session

from app.db.models import PrivacyZoneModel


def list_privacy_zones(db: Session, user_id: str) -> list[tuple[float, float, float]]:
    rows = db.query(PrivacyZoneModel).filter(PrivacyZoneModel.user_id == user_id).all()
    return [(row.center_lat, row.center_lng, row.radius_m) for row in rows if not row.public_claims_allowed]
