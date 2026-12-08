from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.models import PrivacyZoneModel
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.privacy import sweep_cells_into_privacy_zone

router = APIRouter(prefix="/privacy-zones", tags=["privacy"])


class PrivacyZonePayload(BaseModel):
    center_lat: float
    center_lng: float
    radius_m: float = Field(ge=50, le=5000)
    type: str
    public_claims_allowed: bool = False


@router.get("")
def list_zones(db: Session = Depends(get_db), user=Depends(get_current_user)) -> list[dict]:
    return [_zone(row) for row in db.query(PrivacyZoneModel).filter(PrivacyZoneModel.user_id == user.id).all()]


@router.post("")
def create_zone(payload: PrivacyZonePayload, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    zone = PrivacyZoneModel(user_id=user.id, **payload.model_dump())
    db.add(zone)
    db.commit()
    db.refresh(zone)
    # A zone that explicitly allows public claims must NOT hide cells — the
    # analyze path already skips these zones (see list_privacy_zones), so the
    # retroactive sweep has to honour the same flag or existing cells get
    # hidden while new captures stay public.
    if not zone.public_claims_allowed:
        sweep_cells_into_privacy_zone(db, user.id, zone.center_lat, zone.center_lng, zone.radius_m)
    return _zone(zone)


@router.patch("/{zone_id}")
def update_zone(zone_id: int, payload: PrivacyZonePayload, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    zone = _owned(db, zone_id, user.id)
    for key, value in payload.model_dump().items():
        setattr(zone, key, value)
    db.commit()
    db.refresh(zone)
    # Same flag honoured on update — a zone toggled to allow public claims
    # stops sweeping further cells private (already-private cells stay private,
    # the documented safe default).
    if not zone.public_claims_allowed:
        sweep_cells_into_privacy_zone(db, user.id, zone.center_lat, zone.center_lng, zone.radius_m)
    return _zone(zone)


@router.delete("/{zone_id}")
def delete_zone(zone_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    zone = _owned(db, zone_id, user.id)
    # Cells already swept private by this zone STAY private — un-hiding would
    # require deliberate re-exposure logic; keeping them private is the safe
    # default until the user re-captures them.
    db.delete(zone)
    db.commit()
    return {"ok": True}


def _owned(db: Session, zone_id: int, user_id: str) -> PrivacyZoneModel:
    zone = db.get(PrivacyZoneModel, zone_id)
    if not zone or zone.user_id != user_id:
        raise HTTPException(status_code=404, detail="privacy_zone_not_found")
    return zone


def _zone(zone: PrivacyZoneModel) -> dict:
    return {"id": zone.id, "user_id": zone.user_id, "center_lat": zone.center_lat, "center_lng": zone.center_lng, "radius_m": zone.radius_m, "type": zone.type, "public_claims_allowed": zone.public_claims_allowed, "created_at": zone.created_at.isoformat(), "updated_at": zone.updated_at.isoformat()}
