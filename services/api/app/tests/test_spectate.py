from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import LivePosition, SpectatorRequest, User
from app.db.session import SessionLocal, engine
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _auth(email: str, username: str) -> tuple[str, dict]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _enable_spectators(user_id: str) -> None:
    with SessionLocal() as db:
        db.get(User, user_id).allow_spectators = True
        db.commit()


# Requests -------------------------------------------------------------------


def test_create_request_creates_pending_row():
    _, h_a = _auth("a@example.com", "alice")
    runner_id, _ = _auth("b@example.com", "bob")
    response = client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a)
    assert response.status_code == 201
    assert response.json()["status"] == "pending"
    with SessionLocal() as db:
        row = db.query(SpectatorRequest).first()
        assert row is not None
        assert row.runner_id == runner_id


def test_create_request_self_rejected():
    _, h = _auth("a@example.com", "alice")
    response = client.post("/spectate/request", json={"runner_username": "alice"}, headers=h)
    assert response.status_code == 400


def test_create_request_unknown_runner_404():
    _, h = _auth("a@example.com", "alice")
    response = client.post("/spectate/request", json={"runner_username": "nobody"}, headers=h)
    assert response.status_code == 404


def test_spectator_request_pair_is_unique():
    """[wave3-#12] The DB enforces one request row per (requester, runner). The
    route's re-issue logic and decline cooldown depend on this; without the
    constraint, concurrent double-submits created duplicate rows."""
    from sqlalchemy.exc import IntegrityError

    a_id, _ = _auth("a@example.com", "alice")
    b_id, _ = _auth("b@example.com", "bob")
    with SessionLocal() as db:
        db.add(SpectatorRequest(requester_id=a_id, runner_id=b_id, status="pending"))
        db.commit()
    with SessionLocal() as db:
        db.add(SpectatorRequest(requester_id=a_id, runner_id=b_id, status="pending"))
        with pytest.raises(IntegrityError):
            db.commit()


def test_duplicate_request_re_pendings():
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a)
    req_id = client.post("/spectate/requests/1/decline", headers=h_b).json()["id"]
    # Re-issue is allowed once the 24h decline cooldown has elapsed.
    with SessionLocal() as db:
        row = db.get(SpectatorRequest, req_id)
        row.responded_at = datetime.now(timezone.utc) - timedelta(hours=25)
        db.commit()
    response = client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a)
    assert response.status_code == 201
    body = client.get("/spectate/requests", headers=h_b).json()
    incoming = body["incoming"]
    assert len(incoming) == 1
    assert incoming[0]["status"] == "pending"
    assert incoming[0]["id"] == req_id


def test_list_requests_separates_incoming_outgoing():
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a)
    out = client.get("/spectate/requests", headers=h_a).json()
    inc = client.get("/spectate/requests", headers=h_b).json()
    assert len(out["outgoing"]) == 1 and len(out["incoming"]) == 0
    assert len(inc["incoming"]) == 1 and len(inc["outgoing"]) == 0


def test_accept_and_decline_update_status():
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    req = client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a).json()
    accepted = client.post(f"/spectate/requests/{req['id']}/accept", headers=h_b).json()
    assert accepted["status"] == "accepted"
    declined = client.post(f"/spectate/requests/{req['id']}/decline", headers=h_b).json()
    assert declined["status"] == "declined"


def test_revoke_works_for_either_side():
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    req = client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a).json()
    client.post(f"/spectate/requests/{req['id']}/accept", headers=h_b)
    response = client.delete(f"/spectate/requests/{req['id']}", headers=h_b)
    assert response.status_code == 204


def test_third_party_cant_change_request():
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    _, h_c = _auth("c@example.com", "carol")
    req = client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a).json()
    response = client.post(f"/spectate/requests/{req['id']}/accept", headers=h_c)
    assert response.status_code == 404


# Position -------------------------------------------------------------------


def _publish(h: dict) -> None:
    client.post(
        "/spectate/position",
        json={
            "activity_id": "act-1",
            "lat": 52.52,
            "lng": 13.4,
            "accuracy_m": 5,
            "speed_mps": 2.5,
            "heading": 90,
            "distance_m": 1000,
            "duration_seconds": 300,
            "activity_type": "run",
        },
        headers=h,
    )


def test_position_visible_to_accepted_spectator():
    _, h_a = _auth("a@example.com", "alice")
    runner_id, h_b = _auth("b@example.com", "bob")
    req = client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a).json()
    client.post(f"/spectate/requests/{req['id']}/accept", headers=h_b)
    _enable_spectators(runner_id)
    _publish(h_b)
    response = client.get(f"/spectate/{runner_id}/position", headers=h_a)
    assert response.status_code == 200
    body = response.json()
    assert body["active"] is True
    assert body["lat"] == 52.52
    assert body["distance_m"] == 1000


def test_position_forbidden_without_accepted_request():
    _, h_a = _auth("a@example.com", "alice")
    runner_id, h_b = _auth("b@example.com", "bob")
    _enable_spectators(runner_id)
    _publish(h_b)
    response = client.get(f"/spectate/{runner_id}/position", headers=h_a)
    assert response.status_code == 403


def test_position_forbidden_when_request_only_pending():
    _, h_a = _auth("a@example.com", "alice")
    runner_id, h_b = _auth("b@example.com", "bob")
    _enable_spectators(runner_id)
    client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a)
    _publish(h_b)
    response = client.get(f"/spectate/{runner_id}/position", headers=h_a)
    assert response.status_code == 403


def test_position_returns_inactive_after_ttl():
    runner_id, h_b = _auth("b@example.com", "bob")
    _, h_a = _auth("a@example.com", "alice")
    req = client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a).json()
    client.post(f"/spectate/requests/{req['id']}/accept", headers=h_b)
    _enable_spectators(runner_id)
    _publish(h_b)
    # Backdate the published_at past the TTL
    with SessionLocal() as db:
        row = db.query(LivePosition).filter(LivePosition.user_id == runner_id).first()
        row.published_at = datetime.now(timezone.utc) - timedelta(minutes=5)
        db.commit()
    body = client.get(f"/spectate/{runner_id}/position", headers=h_a).json()
    assert body["active"] is False


def test_runner_can_read_own_position_without_accepted_request():
    runner_id, h_b = _auth("b@example.com", "bob")
    _enable_spectators(runner_id)
    _publish(h_b)
    body = client.get(f"/spectate/{runner_id}/position", headers=h_b).json()
    assert body["active"] is True


def test_clear_position_makes_subsequent_poll_inactive():
    runner_id, h_b = _auth("b@example.com", "bob")
    _, h_a = _auth("a@example.com", "alice")
    req = client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a).json()
    client.post(f"/spectate/requests/{req['id']}/accept", headers=h_b)
    _enable_spectators(runner_id)
    _publish(h_b)
    client.delete("/spectate/position", headers=h_b)
    body = client.get(f"/spectate/{runner_id}/position", headers=h_a).json()
    assert body["active"] is False


def test_watchers_endpoint_lists_accepted_only():
    _, h_b = _auth("b@example.com", "bob")
    _, h_a = _auth("a@example.com", "alice")
    _, h_c = _auth("c@example.com", "carol")
    req_a = client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_a).json()
    client.post("/spectate/request", json={"runner_username": "bob"}, headers=h_c)
    client.post(f"/spectate/requests/{req_a['id']}/accept", headers=h_b)
    body = client.get("/spectate/watchers", headers=h_b).json()
    assert len(body["items"]) == 1
    assert body["items"][0]["requester_username"] == "alice"
