from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import h3
import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import CaptureEventModel, ZoneCellModel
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


def _takeover(db, attacker_id: str, victim_id: str, cell_id: str, when: datetime | None = None) -> None:
    db.add(CaptureEventModel(
        activity_id="seed-act",
        user_id=attacker_id,
        h3_cell_id=cell_id,
        previous_owner_id=victim_id,
        new_owner_id=attacker_id,
        capture_type="takeover",
        capture_score=80.0,
        points_awarded=15,
        capture_mode="loop",
        created_at=when or datetime.now(timezone.utc),
    ))


def _own_cell(db, cell_id: str, owner_id: str) -> None:
    db.add(ZoneCellModel(
        h3_cell_id=cell_id, owner_user_id=owner_id, status="vulnerable",
        base_value=1.0, current_multiplier=1.0, lifetime_owner_count=1,
    ))


def _capture_event(db, attacker_id, victim_id, cell_id, capture_type):
    db.add(CaptureEventModel(
        activity_id="seed-act", user_id=attacker_id, h3_cell_id=cell_id,
        previous_owner_id=victim_id, new_owner_id=attacker_id,
        capture_type=capture_type, capture_score=80.0, points_awarded=2,
        capture_mode="loop", created_at=datetime.now(timezone.utc),
    ))


def test_non_takeover_events_are_ignored():
    me_id, h = _auth("me@example.com", "mee")
    other_id, _ = _auth("o@example.com", "other")
    with SessionLocal() as db:
        _capture_event(db, other_id, me_id, "c1", "refresh")
        _capture_event(db, other_id, me_id, "c2", "blocked_protected")
        db.commit()
    body = client.get("/rivals", headers=h).json()
    assert body["nemesis"] is None
    assert body["rivals"] == []


def test_nemesis_tiebreak_prefers_most_recent_clash():
    me_id, h = _auth("me@example.com", "mee")
    older_id, _ = _auth("old@example.com", "older")
    recent_id, _ = _auth("new@example.com", "recent")
    with SessionLocal() as db:
        old_t = datetime.now(timezone.utc) - timedelta(days=5)
        new_t = datetime.now(timezone.utc)
        _takeover(db, older_id, me_id, "o1", when=old_t)
        _takeover(db, recent_id, me_id, "n1", when=new_t)
        db.commit()
    nemesis = client.get("/rivals", headers=h).json()["nemesis"]
    # both took exactly 1 from me; the more recent clash wins the tie
    assert nemesis["user_id"] == recent_id


def test_rival_detail_success_shape():
    me_id, h = _auth("me@example.com", "mee")
    rival_id, _ = _auth("r@example.com", "rival")
    held = h3.latlng_to_cell(52.50, 13.40, 10)
    with SessionLocal() as db:
        _takeover(db, rival_id, me_id, held)
        _own_cell(db, held, rival_id)
        db.commit()
    detail = client.get(f"/rivals/{rival_id}", headers=h).json()
    assert detail["rival"]["user_id"] == rival_id
    assert detail["rival"]["taken_from_me"] == 1
    assert detail["rival"]["net"] == -1
    assert detail["reclaim"]["count"] == 1
    assert detail["reclaim"]["cells"] == [held]
    assert detail["reclaim"]["center"]["lat"] == pytest.approx(52.50, abs=0.01)


def test_no_rivals_for_new_user():
    _, h = _auth("a@example.com", "alice")
    body = client.get("/rivals", headers=h).json()
    assert body["nemesis"] is None
    assert body["rivals"] == []


def test_attacker_becomes_nemesis():
    me_id, h = _auth("me@example.com", "mee")
    rival_id, _ = _auth("r@example.com", "maxrunner")
    with SessionLocal() as db:
        for i in range(3):
            _takeover(db, rival_id, me_id, f"cell-{i}")
        db.commit()
    body = client.get("/rivals", headers=h).json()
    assert body["nemesis"]["user_id"] == rival_id
    assert body["nemesis"]["username"] == "maxrunner"
    assert body["nemesis"]["taken_from_me"] == 3
    assert body["nemesis"]["taken_by_me"] == 0
    assert body["nemesis"]["net"] == -3
    assert len(body["rivals"]) == 1


def test_net_combines_both_directions():
    me_id, h = _auth("me@example.com", "mee")
    rival_id, _ = _auth("r@example.com", "rival")
    with SessionLocal() as db:
        _takeover(db, rival_id, me_id, "c1")
        _takeover(db, me_id, rival_id, "c2")
        _takeover(db, me_id, rival_id, "c3")
        db.commit()
    rival = client.get("/rivals", headers=h).json()["rivals"][0]
    assert rival["taken_from_me"] == 1
    assert rival["taken_by_me"] == 2
    assert rival["net"] == 1


def test_nemesis_is_the_one_who_took_the_most():
    me_id, h = _auth("me@example.com", "mee")
    big_id, _ = _auth("big@example.com", "bigthreat")
    small_id, _ = _auth("small@example.com", "smallthreat")
    with SessionLocal() as db:
        for i in range(5):
            _takeover(db, big_id, me_id, f"b{i}")
        _takeover(db, small_id, me_id, "s0")
        db.commit()
    body = client.get("/rivals", headers=h).json()
    assert body["nemesis"]["user_id"] == big_id
    assert [r["user_id"] for r in body["rivals"]][0] == big_id


def test_only_my_victim_is_listed_but_not_nemesis():
    me_id, h = _auth("me@example.com", "mee")
    victim_id, _ = _auth("v@example.com", "victim")
    with SessionLocal() as db:
        _takeover(db, me_id, victim_id, "v1")
        db.commit()
    body = client.get("/rivals", headers=h).json()
    assert body["nemesis"] is None
    assert len(body["rivals"]) == 1
    assert body["rivals"][0]["taken_from_me"] == 0
    assert body["rivals"][0]["taken_by_me"] == 1


def test_anonymous_rival_shows_runner_alias():
    me_id, h = _auth("me@example.com", "mee")
    rival_id, h_rival = _auth("r@example.com", "secret")
    client.patch("/auth/me", json={"anonymous_leaderboard": True}, headers=h_rival)
    with SessionLocal() as db:
        _takeover(db, rival_id, me_id, "c1")
        db.commit()
    nemesis = client.get("/rivals", headers=h).json()["nemesis"]
    assert nemesis["anonymous"] is True
    assert nemesis["username"] == f"runner-{rival_id[:8]}"


def test_reclaim_lists_only_cells_rival_still_holds():
    me_id, h = _auth("me@example.com", "mee")
    rival_id, _ = _auth("r@example.com", "rival")
    held = h3.latlng_to_cell(52.50, 13.40, 10)
    lost_back = h3.latlng_to_cell(52.51, 13.41, 10)
    with SessionLocal() as db:
        _takeover(db, rival_id, me_id, held)
        _takeover(db, rival_id, me_id, lost_back)
        _own_cell(db, held, rival_id)
        _own_cell(db, lost_back, me_id)
        db.commit()
    detail = client.get(f"/rivals/{rival_id}", headers=h).json()
    assert detail["reclaim"]["count"] == 1
    assert detail["reclaim"]["cells"] == [held]
    assert detail["reclaim"]["center"] is not None
    assert abs(detail["reclaim"]["center"]["lat"] - 52.50) < 0.01


def test_rival_detail_404_for_unknown():
    _, h = _auth("me@example.com", "mee")
    assert client.get("/rivals/nope-id", headers=h).status_code == 404
