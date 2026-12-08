from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, ActivityTag, User, now_utc
from app.db.session import get_db
from app.services.auth import get_current_user

router = APIRouter(prefix="/activities", tags=["activity_tags"])


def _resolve_owned_activity(db: Session, activity_id: str, user_id: str) -> Activity:
    candidates = [activity_id, f"{user_id}:{activity_id}"]
    row = (
        db.query(Activity)
        .filter(Activity.id.in_(candidates), Activity.user_id == user_id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="activity_not_found")
    return row


def _normalise(name: str) -> str:
    """Tags are case-insensitive on read so 'Tempo' and 'tempo' merge into
    one. Stored verbatim though so the user's original casing is preserved."""
    return name.strip()


class TagBody(BaseModel):
    name: str = Field(min_length=1, max_length=40)


@router.post("/{activity_id}/tags", status_code=201)
def add_tag(
    activity_id: str,
    payload: TagBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    activity = _resolve_owned_activity(db, activity_id, user.id)
    name = _normalise(payload.name)
    if not name:
        raise HTTPException(status_code=400, detail="invalid_tag_name")
    # Case-insensitive EXACT match — not ilike(): the tag name is raw user
    # input, and ilike would treat any `_` / `%` in it as SQL wildcards (so
    # adding "a_c" would falsely dedupe against an existing "abc").
    existing = (
        db.query(ActivityTag)
        .filter(
            ActivityTag.activity_id == activity.id,
            func.lower(ActivityTag.name) == name.lower(),
        )
        .first()
    )
    if existing is not None:
        return {"id": existing.id, "name": existing.name, "already_tagged": True}
    row = ActivityTag(
        activity_id=activity.id,
        user_id=user.id,
        name=name,
        created_at=now_utc(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "name": row.name, "already_tagged": False}


@router.delete("/{activity_id}/tags/{tag_id}", status_code=204)
def remove_tag(
    activity_id: str,
    tag_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    activity = _resolve_owned_activity(db, activity_id, user.id)
    row = (
        db.query(ActivityTag)
        .filter(ActivityTag.id == tag_id, ActivityTag.activity_id == activity.id)
        .first()
    )
    if row is None or row.user_id != user.id:
        raise HTTPException(status_code=404, detail="tag_not_found")
    db.delete(row)
    db.commit()
    return Response(status_code=204)


@router.get("/{activity_id}/tags")
def list_tags(
    activity_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    activity = _resolve_owned_activity(db, activity_id, user.id)
    rows = (
        db.query(ActivityTag)
        .filter(ActivityTag.activity_id == activity.id)
        .order_by(ActivityTag.created_at.asc())
        .all()
    )
    return {
        "items": [
            {"id": r.id, "name": r.name, "created_at": r.created_at.isoformat()}
            for r in rows
        ]
    }


# Per-user tag dictionary so the UI can offer autocomplete from previously
# used tags. Distinct + sorted by usage count desc.
@router.get("/tags/dictionary")
def my_tag_dictionary(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    from sqlalchemy import func
    rows = (
        db.query(ActivityTag.name, func.count(ActivityTag.id).label("usage_count"))
        .filter(ActivityTag.user_id == user.id)
        .group_by(ActivityTag.name)
        .order_by(func.count(ActivityTag.id).desc())
        .all()
    )
    return {"items": [{"name": row.name, "usage_count": int(row.usage_count)} for row in rows]}
