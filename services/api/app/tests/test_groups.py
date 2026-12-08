from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import RunGroup, RunGroupMember, User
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


def _create_group(h: dict, name: str = "Morning Crew") -> dict:
    return client.post("/groups", json={"name": name}, headers=h).json()


def _enable_spectators(user_id: str) -> None:
    # Live position is opt-in (allow_spectators defaults off); a group runner
    # must enable it for co-members to see them live.
    with SessionLocal() as db:
        db.get(User, user_id).allow_spectators = True
        db.commit()


def test_create_group_adds_creator_as_member():
    user_id, h = _auth("a@example.com", "alice")
    group = _create_group(h)
    assert group["status"] == "lobby"
    assert len(group["members"]) == 1
    assert group["members"][0]["user_id"] == user_id


def test_join_via_invite_code():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    response = client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    assert response.status_code == 200
    body = response.json()
    assert len(body["members"]) == 2
    assert any(m["user_id"] == user_b_id for m in body["members"])


def test_join_unknown_code_404():
    _, h = _auth("a@example.com", "alice")
    response = client.post("/groups/join", json={"invite_code": "NOPE"}, headers=h)
    assert response.status_code == 404


def test_join_finished_group_409():
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post(f"/groups/{group['id']}/finish", headers=h_a)
    response = client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    assert response.status_code == 409


def test_start_transitions_to_active():
    _, h_a = _auth("a@example.com", "alice")
    group = _create_group(h_a)
    response = client.post(f"/groups/{group['id']}/start", headers=h_a)
    assert response.json()["status"] == "active"
    assert response.json()["started_at"] is not None


def test_finish_transitions_to_finished():
    _, h_a = _auth("a@example.com", "alice")
    group = _create_group(h_a)
    client.post(f"/groups/{group['id']}/start", headers=h_a)
    response = client.post(f"/groups/{group['id']}/finish", headers=h_a)
    assert response.json()["status"] == "finished"


def test_non_member_cant_start_or_view():
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    response = client.post(f"/groups/{group['id']}/start", headers=h_b)
    assert response.status_code == 404
    response = client.get(f"/groups/{group['id']}", headers=h_b)
    assert response.status_code == 404


def test_leave_removes_membership_and_auto_finishes_last():
    _, h_a = _auth("a@example.com", "alice")
    group = _create_group(h_a)
    response = client.post(f"/groups/{group['id']}/leave", headers=h_a)
    assert response.status_code == 204
    with SessionLocal() as db:
        g = db.query(RunGroup).filter(RunGroup.id == group["id"]).first()
        assert g.status == "finished"
        m = db.query(RunGroupMember).filter(RunGroupMember.group_id == group["id"]).first()
        assert m.left_at is not None


def test_my_groups_lists_lobby_and_active_only():
    _, h_a = _auth("a@example.com", "alice")
    g1 = _create_group(h_a, "lobby-one")
    g2 = _create_group(h_a, "active-one")
    g3 = _create_group(h_a, "finished-one")
    client.post(f"/groups/{g2['id']}/start", headers=h_a)
    client.post(f"/groups/{g3['id']}/finish", headers=h_a)
    body = client.get("/groups", headers=h_a).json()
    names = {item["name"] for item in body["items"]}
    assert names == {"lobby-one", "active-one"}


def test_rejoin_after_leave_resurrects_membership():
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    code = group["invite_code"]
    client.post("/groups/join", json={"invite_code": code}, headers=h_b)
    client.post(f"/groups/{group['id']}/leave", headers=h_b)
    response = client.post("/groups/join", json={"invite_code": code}, headers=h_b)
    assert response.status_code == 200
    body = response.json()
    assert len(body["members"]) == 2


# Group-aware spectator-position permission ---------------------------------


def test_non_creator_member_cannot_start_group():
    """A non-creator member must get 403 when trying to start the group."""
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    # Bob is a member but not the creator — should be forbidden
    response = client.post(f"/groups/{group['id']}/start", headers=h_b)
    assert response.status_code == 403
    assert response.json()["detail"] == "not_group_creator"


def test_creator_can_start_group():
    """The creator must be able to start the group."""
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    response = client.post(f"/groups/{group['id']}/start", headers=h_a)
    assert response.status_code == 200
    assert response.json()["status"] == "active"


def test_non_creator_member_cannot_finish_group():
    """A non-creator member must get 403 when trying to finish the group."""
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    client.post(f"/groups/{group['id']}/start", headers=h_a)
    response = client.post(f"/groups/{group['id']}/finish", headers=h_b)
    assert response.status_code == 403
    assert response.json()["detail"] == "not_group_creator"


def test_creator_can_finish_group():
    """The creator must be able to finish the group."""
    _, h_a = _auth("a@example.com", "alice")
    _, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    client.post(f"/groups/{group['id']}/start", headers=h_a)
    response = client.post(f"/groups/{group['id']}/finish", headers=h_a)
    assert response.status_code == 200
    assert response.json()["status"] == "finished"


def test_group_members_can_see_each_others_position_while_active():
    user_a_id, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    client.post(f"/groups/{group['id']}/start", headers=h_a)
    _enable_spectators(user_b_id)
    client.post(
        "/spectate/position",
        json={
            "activity_id": "act-1",
            "lat": 52.5,
            "lng": 13.4,
            "distance_m": 100,
            "duration_seconds": 30,
            "activity_type": "run",
        },
        headers=h_b,
    )
    response = client.get(f"/spectate/{user_b_id}/position", headers=h_a)
    assert response.status_code == 200
    assert response.json()["active"] is True


def test_blocked_member_hidden_from_each_other_in_group():
    """B6: A and B are in the same group. After A blocks B, each sees the
    other excluded from the member list. An unblocked third member C still
    sees everyone."""
    user_a_id, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    user_c_id, h_c = _auth("c@example.com", "charlie")
    # A creates, B and C join
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_c)
    # Verify all three see each other before the block
    body_before = client.get(f"/groups/{group['id']}", headers=h_a).json()
    assert len(body_before["members"]) == 3
    # A blocks B
    resp = client.post("/moderation/block", json={"user_id": user_b_id}, headers=h_a)
    assert resp.status_code == 201
    # A's view: B is gone, A and C remain
    body_a = client.get(f"/groups/{group['id']}", headers=h_a).json()
    member_ids_a = {m["user_id"] for m in body_a["members"]}
    assert user_b_id not in member_ids_a, "A should not see B after blocking"
    assert user_a_id in member_ids_a, "A must still see themselves"
    assert user_c_id in member_ids_a, "A must still see C"
    # B's view: A is gone (block is bilateral), B and C remain
    body_b = client.get(f"/groups/{group['id']}", headers=h_b).json()
    member_ids_b = {m["user_id"] for m in body_b["members"]}
    assert user_a_id not in member_ids_b, "B should not see A after being blocked"
    assert user_b_id in member_ids_b, "B must still see themselves"
    assert user_c_id in member_ids_b, "B must still see C"
    # C's view: unaffected — sees everyone
    body_c = client.get(f"/groups/{group['id']}", headers=h_c).json()
    member_ids_c = {m["user_id"] for m in body_c["members"]}
    assert member_ids_c == {user_a_id, user_b_id, user_c_id}, "C should see all three members"


def test_group_visibility_revoked_when_group_finishes():
    _, h_a = _auth("a@example.com", "alice")
    user_b_id, h_b = _auth("b@example.com", "bob")
    group = _create_group(h_a)
    client.post("/groups/join", json={"invite_code": group["invite_code"]}, headers=h_b)
    client.post(f"/groups/{group['id']}/start", headers=h_a)
    client.post(f"/groups/{group['id']}/finish", headers=h_a)
    _enable_spectators(user_b_id)
    client.post(
        "/spectate/position",
        json={"activity_id": "act-1", "lat": 52.5, "lng": 13.4, "distance_m": 0, "duration_seconds": 0},
        headers=h_b,
    )
    response = client.get(f"/spectate/{user_b_id}/position", headers=h_a)
    assert response.status_code == 403
