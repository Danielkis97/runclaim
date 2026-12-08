from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.rivals import rival_detail, rivals_overview

router = APIRouter(prefix="/rivals", tags=["rivals"])


@router.get("")
def get_rivals(db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    return rivals_overview(db, user.id)


@router.get("/{rival_id}")
def get_rival_detail(rival_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    detail = rival_detail(db, user.id, rival_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="rival_not_found")
    return detail
