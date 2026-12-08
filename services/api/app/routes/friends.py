from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.services.auth import get_current_user
from app.services.friends import list_friends, request_friend, respond_to_request, unfriend
from app.services.rate_limit import limiter, user_or_ip_key

router = APIRouter(prefix="/friends", tags=["friends"])


class FriendRequest(BaseModel):
    username: str = Field(min_length=1, max_length=40)


@router.get("")
def get_friends(db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    return list_friends(db, user)


@router.post("/request")
@limiter.limit("20/hour", key_func=user_or_ip_key)
def post_friend_request(request: Request, payload: FriendRequest, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    row = request_friend(db, user, payload.username)
    return {
        "id": row.id,
        "status": row.status,
        "addressee_id": row.addressee_id,
    }


@router.post("/{request_id}/accept")
def accept_request(request_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    row = respond_to_request(db, user, request_id, accept=True)
    return {"id": row.id, "status": row.status}


@router.post("/{request_id}/decline")
def decline_request(request_id: int, db: Session = Depends(get_db), user=Depends(get_current_user)) -> dict:
    row = respond_to_request(db, user, request_id, accept=False)
    return {"id": row.id, "status": row.status}


@router.delete("/{user_id}", status_code=204)
def delete_friend(user_id: str, db: Session = Depends(get_db), user=Depends(get_current_user)) -> Response:
    unfriend(db, user, user_id)
    return Response(status_code=204)


