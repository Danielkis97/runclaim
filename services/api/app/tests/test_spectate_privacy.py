from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import (
    LivePosition, RunGroup, RunGroupMember, SpectatorRequest, User, now_utc,
)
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


def test_new_user_defaults_to_spectators_off():
    uid, _ = _auth("a@example.com", "alice")
    with SessionLocal() as db:
        u = db.get(User, uid)
        assert u.allow_spectators is False


def test_register_response_carries_allow_spectators():
    # The token response (UserResponse) must include allow_spectators so the
    # mobile Settings toggle isn't stale-OFF right after login/register.
    body = client.post(
        "/auth/register",
        json={"email": "reg@example.com", "username": "reguser", "password": "password123", "age_confirmed": True},
    ).json()
    assert body["user"]["allow_spectators"] is False


def _enable_spectators(uid: str) -> None:
    with SessionLocal() as db:
        u = db.get(User, uid)
        u.allow_spectators = True
        db.commit()


def _publish(headers: dict, activity_id: str = "act-1") -> None:
    client.post("/spectate/position", headers=headers, json={
        "activity_id": activity_id, "lat": 52.5, "lng": 13.4,
        "distance_m": 100, "duration_seconds": 60,
    })


def _accept_spectate(runner_h: dict, spectator_username: str, spectator_h: dict, runner_username: str) -> None:
    req = client.post("/spectate/request", headers=spectator_h, json={"runner_username": runner_username}).json()
    client.post(f"/spectate/requests/{req['id']}/accept", headers=runner_h)


def test_accepted_spectator_sees_position_when_enabled():
    runner_id, runner_h = _auth("runner@example.com", "runner")
    spec_id, spec_h = _auth("spec@example.com", "spectator")
    _enable_spectators(runner_id)
    _accept_spectate(runner_h, "spectator", spec_h, "runner")
    _publish(runner_h)
    res = client.get(f"/spectate/{runner_id}/position", headers=spec_h).json()
    assert res["active"] is True
    assert res["lat"] == 52.5


def test_master_switch_off_hides_position_from_accepted_spectator():
    runner_id, runner_h = _auth("runner@example.com", "runner")
    spec_id, spec_h = _auth("spec@example.com", "spectator")
    _enable_spectators(runner_id)
    _accept_spectate(runner_h, "spectator", spec_h, "runner")
    _publish(runner_h)
    with SessionLocal() as db:
        db.get(User, runner_id).allow_spectators = False
        db.commit()
    res = client.get(f"/spectate/{runner_id}/position", headers=spec_h).json()
    assert res["active"] is False


def test_publish_is_noop_when_spectators_off():
    runner_id, runner_h = _auth("runner@example.com", "runner")
    _publish(runner_h)
    with SessionLocal() as db:
        assert db.query(LivePosition).filter(LivePosition.user_id == runner_id).first() is None


def test_block_then_peek_denied():
    runner_id, runner_h = _auth("runner@example.com", "runner")
    spec_id, spec_h = _auth("spec@example.com", "spectator")
    _enable_spectators(runner_id)
    _accept_spectate(runner_h, "spectator", spec_h, "runner")
    _publish(runner_h)
    # spectator CAN see the position before the block (proves causality)
    pre = client.get(f"/spectate/{runner_id}/position", headers=spec_h)
    assert pre.status_code == 200
    assert pre.json()["active"] is True
    # runner blocks the spectator -> access severed
    client.post("/moderation/block", headers=runner_h, json={"user_id": spec_id})
    res = client.get(f"/spectate/{runner_id}/position", headers=spec_h)
    assert res.status_code == 403


def test_toggle_off_mid_run_clears_existing_position_row():
    runner_id, runner_h = _auth("toggle@example.com", "toggler")
    _enable_spectators(runner_id)
    _publish(runner_h)
    with SessionLocal() as db:
        assert db.query(LivePosition).filter(LivePosition.user_id == runner_id).first() is not None
    with SessionLocal() as db:
        db.get(User, runner_id).allow_spectators = False
        db.commit()
    _publish(runner_h)  # opt-out path must delete the stale row
    with SessionLocal() as db:
        assert db.query(LivePosition).filter(LivePosition.user_id == runner_id).first() is None


def test_group_comember_also_hidden_when_master_switch_off():
    # Runner has spectating OFF; a co-member in an active group must NOT see
    # the runner's live position (the master switch gates the group path too).
    runner_id, runner_h = _auth("runner@example.com", "runner")
    mate_id, mate_h = _auth("mate@example.com", "mate")
    g = client.post("/groups", headers=runner_h, json={"name": "Crew"}).json()
    client.post(f"/groups/{g['id']}/start", headers=runner_h)
    client.post("/groups/join", headers=mate_h, json={"invite_code": g["invite_code"]})
    # runner is opted-out (default), so publish is a no-op and read is gated
    _publish(runner_h)
    res = client.get(f"/spectate/{runner_id}/position", headers=mate_h).json()
    assert res["active"] is False


def test_group_comember_sees_position_when_master_switch_on():
    runner_id, runner_h = _auth("runner@example.com", "runner")
    mate_id, mate_h = _auth("mate@example.com", "mate")
    _enable_spectators(runner_id)
    g = client.post("/groups", headers=runner_h, json={"name": "Crew"}).json()
    client.post(f"/groups/{g['id']}/start", headers=runner_h)
    client.post("/groups/join", headers=mate_h, json={"invite_code": g["invite_code"]})
    _publish(runner_h)
    res = client.get(f"/spectate/{runner_id}/position", headers=mate_h).json()
    assert res["active"] is True


def test_block_cascades_spectate_grant_and_clears_watcher():
    runner_id, runner_h = _auth("runner@example.com", "runner")
    spec_id, spec_h = _auth("spec@example.com", "spectator")
    _enable_spectators(runner_id)
    _accept_spectate(runner_h, "spectator", spec_h, "runner")
    # watcher present before block
    assert len(client.get("/spectate/watchers", headers=runner_h).json()["items"]) == 1
    client.post("/moderation/block", headers=runner_h, json={"user_id": spec_id})
    # spectate rows between the pair are gone
    with SessionLocal() as db:
        rows = db.query(SpectatorRequest).filter(
            ((SpectatorRequest.requester_id == spec_id) & (SpectatorRequest.runner_id == runner_id))
            | ((SpectatorRequest.requester_id == runner_id) & (SpectatorRequest.runner_id == spec_id))
        ).all()
        assert rows == []
    # and the watcher list is empty
    assert client.get("/spectate/watchers", headers=runner_h).json()["items"] == []


def _make_active_group(creator_h: dict) -> str:
    g = client.post("/groups", headers=creator_h, json={"name": "Crew"}).json()
    client.post(f"/groups/{g['id']}/start", headers=creator_h)
    return g["invite_code"]


def test_blocked_user_cannot_join_group_with_active_member():
    a_id, a_h = _auth("a@example.com", "alice")
    b_id, b_h = _auth("b@example.com", "bob")
    code = _make_active_group(a_h)
    client.post("/moderation/block", headers=a_h, json={"user_id": b_id})
    res = client.post("/groups/join", headers=b_h, json={"invite_code": code})
    assert res.status_code == 403


def test_group_coview_revoked_after_block():
    a_id, a_h = _auth("a@example.com", "alice")
    b_id, b_h = _auth("b@example.com", "bob")
    _enable_spectators(a_id)
    code = _make_active_group(a_h)
    client.post("/groups/join", headers=b_h, json={"invite_code": code})
    _publish(a_h)
    # bob (co-member) can see alice live
    assert client.get(f"/spectate/{a_id}/position", headers=b_h).json()["active"] is True
    # alice blocks bob -> co-view severed
    client.post("/moderation/block", headers=a_h, json={"user_id": b_id})
    assert client.get(f"/spectate/{a_id}/position", headers=b_h).status_code == 403


def test_spectate_redeclined_request_is_rate_limited():
    runner_id, runner_h = _auth("runner@example.com", "runner")
    spec_id, spec_h = _auth("spec@example.com", "spectator")
    req = client.post("/spectate/request", headers=spec_h, json={"runner_username": "runner"}).json()
    client.post(f"/spectate/requests/{req['id']}/decline", headers=runner_h)
    # immediate re-request -> 429
    again = client.post("/spectate/request", headers=spec_h, json={"runner_username": "runner"})
    assert again.status_code == 429
    # back-date the decline beyond the cooldown -> allowed
    with SessionLocal() as db:
        row = db.query(SpectatorRequest).filter(
            SpectatorRequest.requester_id == spec_id, SpectatorRequest.runner_id == runner_id
        ).first()
        row.responded_at = datetime.now(timezone.utc) - timedelta(hours=25)
        db.commit()
    ok = client.post("/spectate/request", headers=spec_h, json={"runner_username": "runner"})
    assert ok.status_code == 201


def test_friend_redeclined_request_is_rate_limited():
    a_id, a_h = _auth("a@example.com", "alice")
    b_id, b_h = _auth("b@example.com", "bob")
    req = client.post("/friends/request", headers=a_h, json={"username": "bob"}).json()
    client.post(f"/friends/{req['id']}/decline", headers=b_h)
    again = client.post("/friends/request", headers=a_h, json={"username": "bob"})
    assert again.status_code == 429


def test_patch_me_round_trips_allow_spectators():
    uid, h = _auth("u@example.com", "user")
    assert client.get("/auth/me", headers=h).json()["allow_spectators"] is False
    patched = client.patch("/auth/me", headers=h, json={"allow_spectators": True})
    assert patched.status_code == 200
    assert patched.json()["allow_spectators"] is True
    assert client.get("/auth/me", headers=h).json()["allow_spectators"] is True
