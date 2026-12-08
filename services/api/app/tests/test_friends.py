from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Friendship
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


def _auth(email: str, username: str) -> dict:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


def test_friend_request_creates_pending_row():
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    response = client.post("/friends/request", json={"username": "bob"}, headers=h_a)
    assert response.status_code == 200
    assert response.json()["status"] == "pending"
    body = client.get("/friends", headers=h_a).json()
    assert len(body["outgoing_requests"]) == 1
    body_b = client.get("/friends", headers=h_b).json()
    assert len(body_b["incoming_requests"]) == 1


def test_friend_request_unknown_username_404():
    h = _auth("a@example.com", "alice")
    response = client.post("/friends/request", json={"username": "nobody"}, headers=h)
    assert response.status_code == 404


def test_cannot_friend_self():
    h = _auth("self@example.com", "selfuser")
    response = client.post("/friends/request", json={"username": "selfuser"}, headers=h)
    assert response.status_code == 400


def test_block_severs_friendship_and_blocks_refriend():
    from app.db.models import User

    h_a = _auth("ba@example.com", "alice_b")
    h_b = _auth("bb@example.com", "bob_b")
    req = client.post("/friends/request", json={"username": "bob_b"}, headers=h_a).json()
    client.post(f"/friends/{req['id']}/accept", headers=h_b)
    with SessionLocal() as db:
        bob_id = db.query(User).filter(User.username == "bob_b").first().id

    assert client.post("/moderation/block", json={"user_id": bob_id}, headers=h_a).status_code == 201

    # Friendship is severed in both directions.
    with SessionLocal() as db:
        assert db.query(Friendship).count() == 0
    # And the blocked user cannot re-initiate a friendship (block hidden as 404).
    assert client.post("/friends/request", json={"username": "alice_b"}, headers=h_b).status_code == 404


def test_accept_request_creates_friendship():
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    req = client.post("/friends/request", json={"username": "bob"}, headers=h_a).json()
    response = client.post(f"/friends/{req['id']}/accept", headers=h_b)
    assert response.status_code == 200
    assert response.json()["status"] == "accepted"
    body_a = client.get("/friends", headers=h_a).json()
    body_b = client.get("/friends", headers=h_b).json()
    assert len(body_a["friends"]) == 1
    assert len(body_b["friends"]) == 1
    assert body_a["friends"][0]["username"] == "bob"
    assert body_b["friends"][0]["username"] == "alice"


def test_decline_request_blocks_friendship():
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    req = client.post("/friends/request", json={"username": "bob"}, headers=h_a).json()
    response = client.post(f"/friends/{req['id']}/decline", headers=h_b)
    assert response.status_code == 200
    assert response.json()["status"] == "declined"
    body = client.get("/friends", headers=h_a).json()
    assert len(body["friends"]) == 0
    assert len(body["outgoing_requests"]) == 0


def test_only_addressee_can_respond():
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    h_c = _auth("c@example.com", "carol")
    req = client.post("/friends/request", json={"username": "bob"}, headers=h_a).json()
    response = client.post(f"/friends/{req['id']}/accept", headers=h_c)
    assert response.status_code == 404  # carol doesn't own the request


def test_duplicate_pending_request_is_409():
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    client.post("/friends/request", json={"username": "bob"}, headers=h_a)
    response = client.post("/friends/request", json={"username": "bob"}, headers=h_a)
    assert response.status_code == 409


def test_reciprocal_pending_request_auto_accepts():
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    client.post("/friends/request", json={"username": "bob"}, headers=h_a)
    response = client.post("/friends/request", json={"username": "alice"}, headers=h_b)
    assert response.status_code == 200
    assert response.json()["status"] == "accepted"


def test_redoing_request_after_decline_works():
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    req = client.post("/friends/request", json={"username": "bob"}, headers=h_a).json()
    client.post(f"/friends/{req['id']}/decline", headers=h_b)
    # Re-request is blocked by the 24h decline cooldown; allowed once elapsed.
    with SessionLocal() as db:
        row = db.get(Friendship, req["id"])
        row.responded_at = datetime.now(timezone.utc) - timedelta(hours=25)
        db.commit()
    response = client.post("/friends/request", json={"username": "bob"}, headers=h_a)
    assert response.status_code == 200
    assert response.json()["status"] == "pending"


def test_unfriend_removes_friendship():
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    body_a = client.post("/friends/request", json={"username": "bob"}, headers=h_a).json()
    client.post(f"/friends/{body_a['id']}/accept", headers=h_b)
    b_id = client.get("/auth/me", headers=h_b).json()["id"]
    response = client.delete(f"/friends/{b_id}", headers=h_a)
    assert response.status_code == 204
    assert len(client.get("/friends", headers=h_a).json()["friends"]) == 0


def test_friends_only_leaderboard_filters_scope():
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    h_c = _auth("c@example.com", "carol")
    # Alice + Bob become friends; Carol stays outside the circle.
    req = client.post("/friends/request", json={"username": "bob"}, headers=h_a).json()
    client.post(f"/friends/{req['id']}/accept", headers=h_b)
    # All three need at least one entry on the board, otherwise the filter
    # would be meaningless. Seed via the leaderboard table directly.
    # Hit the endpoint once so leaderboard_response creates its weekly season;
    # we then seed entries against that exact season so the filter test sees
    # them when it queries again.
    client.get("/leaderboards/weekly", headers=h_a)
    from app.db.models import LeaderboardEntryModel, SeasonModel
    with SessionLocal() as db:
        season = db.query(SeasonModel).filter(SeasonModel.type == "weekly").first()
        users = {row["username"]: row["id"] for row in [
            client.get("/auth/me", headers=h_a).json(),
            client.get("/auth/me", headers=h_b).json(),
            client.get("/auth/me", headers=h_c).json(),
        ]}
        for username, user_id in users.items():
            db.add(LeaderboardEntryModel(
                season_id=season.id, user_id=user_id, leaderboard_type="overall",
                points_total=100 if username == "alice" else 80 if username == "bob" else 60,
            ))
        db.commit()
    # Global board includes carol.
    global_board = client.get("/leaderboards/weekly", headers=h_a).json()
    usernames_global = {e["username"] for e in global_board["entries"]}
    assert "carol" in usernames_global
    # Friends-only board excludes carol but keeps alice (self) and bob (friend).
    friends_board = client.get("/leaderboards/weekly?scope=friends", headers=h_a).json()
    usernames_friends = {e["username"] for e in friends_board["entries"]}
    assert "carol" not in usernames_friends
    assert {"alice", "bob"}.issubset(usernames_friends)
    assert friends_board["scope"] == "friends"


def test_me_rank_uses_friends_scope():
    """[#17b] On a friends board the 'me' card must rank within the friend set,
    not globally. Alice is #2 globally (a non-friend has more points) but #1
    among her friends — the friends board must report rank 1, not 2."""
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    h_c = _auth("c@example.com", "carol")
    req = client.post("/friends/request", json={"username": "bob"}, headers=h_a).json()
    client.post(f"/friends/{req['id']}/accept", headers=h_b)

    client.get("/leaderboards/weekly", headers=h_a)
    from app.db.models import LeaderboardEntryModel, SeasonModel
    with SessionLocal() as db:
        season = db.query(SeasonModel).filter(SeasonModel.type == "weekly").first()
        points = {"alice": 100, "bob": 80, "carol": 200}  # carol (non-friend) tops the global board
        users = {row["username"]: row["id"] for row in [
            client.get("/auth/me", headers=h_a).json(),
            client.get("/auth/me", headers=h_b).json(),
            client.get("/auth/me", headers=h_c).json(),
        ]}
        for username, user_id in users.items():
            db.add(LeaderboardEntryModel(
                season_id=season.id, user_id=user_id, leaderboard_type="overall",
                points_total=points[username],
            ))
        db.commit()

    # Globally: carol(200) #1, alice(100) #2.
    global_board = client.get("/leaderboards/weekly", headers=h_a).json()
    assert global_board["me"]["rank"] == 2

    # Among friends (alice + bob only): alice(100) #1, bob(80) #2.
    friends_board = client.get("/leaderboards/weekly?scope=friends", headers=h_a).json()
    assert friends_board["me"]["rank"] == 1
    assert friends_board["me"]["points_total"] == 100


def test_anonymous_user_full_id_not_leaked_on_leaderboard():
    """[wave3-#5] An anonymous user's FULL id must not appear in another viewer's
    leaderboard — only the 8-char prefix already shown in the public name (the
    full id is queryable against profile/cell/activity endpoints and would
    de-anonymise them). The viewer's own id stays intact for 'you' highlighting."""
    h_a = _auth("a@example.com", "alice")  # viewer, not anonymous
    h_b = _auth("b@example.com", "bob")     # anonymous
    alice_id = client.get("/auth/me", headers=h_a).json()["id"]
    bob_id = client.get("/auth/me", headers=h_b).json()["id"]
    client.patch("/auth/me", json={"anonymous_leaderboard": True}, headers=h_b)

    client.get("/leaderboards/weekly", headers=h_a)  # create the weekly season
    from app.db.models import LeaderboardEntryModel, SeasonModel
    with SessionLocal() as db:
        season = db.query(SeasonModel).filter(SeasonModel.type == "weekly").first()
        for uid, pts in ((alice_id, 50), (bob_id, 100)):
            db.add(LeaderboardEntryModel(season_id=season.id, user_id=uid, leaderboard_type="overall", points_total=pts))
        db.commit()

    entries = client.get("/leaderboards/weekly", headers=h_a).json()["entries"]
    bob_entry = next(e for e in entries if e["username"] == f"runner-{bob_id[:8]}")
    assert bob_entry["is_anonymous"] is True
    assert bob_entry["user_id"] == bob_id[:8]   # 8-char prefix only
    assert bob_entry["user_id"] != bob_id        # NOT the full id
    alice_entry = next(e for e in entries if e["username"] == "alice")
    assert alice_entry["user_id"] == alice_id    # viewer's own full id preserved


def test_unauthenticated_friends_request_blocked():
    assert client.get("/friends").status_code == 401
    assert client.post("/friends/request", json={"username": "anyone"}).status_code == 401
