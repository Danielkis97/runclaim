from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.models import NotificationLog, now_utc
from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.push import register_token, unregister_token

router = APIRouter(prefix="/notifications", tags=["notifications"])


class RegisterPushTokenRequest(BaseModel):
    expo_token: str = Field(min_length=8, max_length=255)
    platform: str | None = Field(default=None, max_length=16)


class UnregisterPushTokenRequest(BaseModel):
    expo_token: str = Field(min_length=8, max_length=255)


@router.post("/register", status_code=204)
def register(payload: RegisterPushTokenRequest, db: Session = Depends(get_db), user=Depends(get_current_user)):
    register_token(db, user.id, payload.expo_token, payload.platform)
    return None


@router.post("/unregister", status_code=204)
def unregister(payload: UnregisterPushTokenRequest, db: Session = Depends(get_db), user=Depends(get_current_user)):
    unregister_token(db, user.id, payload.expo_token)
    return None


@router.get("/inbox")
def get_inbox(
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> dict:
    """In-app notification inbox. Latest first. Each row is a mirror of one
    send_to_user dispatch (only categories the user has not muted)."""
    rows = (
        db.query(NotificationLog)
        .filter(NotificationLog.user_id == user.id)
        .order_by(NotificationLog.created_at.desc())
        .limit(limit)
        .all()
    )
    unread = (
        db.query(NotificationLog)
        .filter(NotificationLog.user_id == user.id, NotificationLog.read_at.is_(None))
        .count()
    )
    return {
        "unread": int(unread),
        "items": [
            {
                "id": row.id,
                "category": row.category,
                "title": row.title,
                "body": row.body,
                "data": json.loads(row.data_json) if row.data_json else None,
                "read": row.read_at is not None,
                "created_at": row.created_at.isoformat(),
            }
            for row in rows
        ],
    }


@router.post("/inbox/read-all", status_code=204)
def mark_all_read(db: Session = Depends(get_db), user=Depends(get_current_user)):
    now = now_utc()
    db.query(NotificationLog).filter(
        NotificationLog.user_id == user.id,
        NotificationLog.read_at.is_(None),
    ).update({NotificationLog.read_at: now}, synchronize_session=False)
    db.commit()
    return None


@router.post("/inbox/{notification_id}/read", status_code=204)
def mark_read(notification_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)):
    row = db.query(NotificationLog).filter(NotificationLog.id == notification_id).first()
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="notification_not_found")
    if row.read_at is None:
        row.read_at = now_utc()
        db.commit()
    return None
