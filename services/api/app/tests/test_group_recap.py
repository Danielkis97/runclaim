from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, CaptureEventModel, GroupCaptureCredit, RunGroup, RunGroupMember
from app.db.session import SessionLocal, engine
from app.main import app

client = TestClient(app)
WIN_START = datetime(2026, 5, 1, 10, 0, tzinfo=timezone.utc)
WIN_END = datetime(2026, 5, 1, 11, 0, tzinfo=timezone.utc)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _auth(email, username):
    body = client.post("/auth/register", json={"email": email, "username": username, "password": "password123", "age_confirmed": True}).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _mk_group(db, creator_id, member_ids, status="finished", started=WIN_START, ended=WIN_END):
    g = RunGroup(name="Crew", creator_id=creator_id, status=status, invite_code=f"inv{creator_id[:6]}",
                 started_at=started, ended_at=ended)
    db.add(g); db.flush()
    for uid in member_ids:
        db.add(RunGroupMember(group_id=g.id, user_id=uid))
    db.flush()
    return g


def _activity(db, uid, when, dist=1000.0, aid=None):
    aid = aid or f"{uid}-{when.isoformat()}"
    db.add(Activity(
        id=aid, user_id=uid, type="run", started_at=when, ended_at=when,
        duration_seconds=600, moving_duration_seconds=600, distance_m=dist, avg_speed_kmh=6, max_speed_kmh=8,
        avg_pace_sec_km=600, pause_ratio=0, gps_quality_score=0.9, anti_cheat_score=95, claim_integrity=1.0,
        is_valid_for_capture=True, analysis_status="valid_capture",
    ))
    db.flush()
    return aid


def _capture(db, uid, aid, cid, ctype="neutral"):
    db.add(CaptureEventModel(activity_id=aid, user_id=uid, h3_cell_id=cid, new_owner_id=uid,
                             capture_type=ctype, capture_score=1.0, points_awarded=1))
    db.flush()


def test_group_recap_finished():
    uid_a, h_a = _auth("a@x.com", "alice")
    uid_b, _ = _auth("b@x.com", "bob")
    with SessionLocal() as db:
        g = _mk_group(db, uid_a, [uid_a, uid_b])
        # alice: 2 in-window runs (3000m total) + 2 captures + 1 co-capture
        a1 = _activity(db, uid_a, WIN_START + timedelta(minutes=5), 2000, aid="a1")
        a2 = _activity(db, uid_a, WIN_START + timedelta(minutes=30), 1000, aid="a2")
        _capture(db, uid_a, a1, "cellA1"); _capture(db, uid_a, a1, "cellA2")
        db.add(GroupCaptureCredit(capture_event_id=1, co_user_id=uid_a, group_id=g.id, h3_cell_id="cx"))
        # bob: 1 in-window run (500m), 0 captures
        _activity(db, uid_b, WIN_START + timedelta(minutes=10), 500, aid="b1")
        # alice: an OUT-of-window run (must be excluded)
        _activity(db, uid_a, WIN_END + timedelta(minutes=5), 9999, aid="a-out")
        db.commit()
        gid = g.id
    body = client.get(f"/groups/{gid}/recap", headers=h_a).json()
    parts = {p["user_id"]: p for p in body["participants"]}
    assert parts[uid_a]["distance_m"] == 3000.0 and parts[uid_a]["captures"] == 2 and parts[uid_a]["co_captures"] == 1
    assert parts[uid_b]["distance_m"] == 500.0 and parts[uid_b]["captures"] == 0
    assert body["totals"] == {"distance_m": 3500.0, "captures": 2, "co_captures": 1, "member_count": 2}
    assert body["mvp"] == uid_a
    assert body["group"]["duration_seconds"] == 3600


def test_mvp_tiebreak_on_distance():
    uid_a, h_a = _auth("a@x.com", "alice")
    uid_b, _ = _auth("b@x.com", "bob")
    with SessionLocal() as db:
        g = _mk_group(db, uid_a, [uid_a, uid_b])
        a1 = _activity(db, uid_a, WIN_START + timedelta(minutes=5), 1000, aid="a1")
        b1 = _activity(db, uid_b, WIN_START + timedelta(minutes=5), 5000, aid="b1")  # bob runs further
        _capture(db, uid_a, a1, "ca"); _capture(db, uid_b, b1, "cb")               # both 1 capture -> tie
        db.commit(); gid = g.id
    assert client.get(f"/groups/{gid}/recap", headers=h_a).json()["mvp"] == uid_b   # distance breaks tie


def test_recap_no_captures_mvp_none():
    uid_a, h_a = _auth("a@x.com", "alice")
    with SessionLocal() as db:
        g = _mk_group(db, uid_a, [uid_a])
        _activity(db, uid_a, WIN_START + timedelta(minutes=5), 1000, aid="a1")
        db.commit(); gid = g.id
    assert client.get(f"/groups/{gid}/recap", headers=h_a).json()["mvp"] is None


def test_recap_members_only_404():
    uid_a, _ = _auth("a@x.com", "alice")
    _, h_stranger = _auth("s@x.com", "stranger")
    with SessionLocal() as db:
        g = _mk_group(db, uid_a, [uid_a]); db.commit(); gid = g.id
    assert client.get(f"/groups/{gid}/recap", headers=h_stranger).status_code == 404


def test_recap_not_started_400():
    uid_a, h_a = _auth("a@x.com", "alice")
    with SessionLocal() as db:
        g = _mk_group(db, uid_a, [uid_a], status="lobby", started=None, ended=None); db.commit(); gid = g.id
    assert client.get(f"/groups/{gid}/recap", headers=h_a).status_code == 400


def test_recap_duration_never_negative():
    uid_a, h_a = _auth("a@x.com", "alice")
    future = datetime(2099, 1, 1, tzinfo=timezone.utc)
    with SessionLocal() as db:
        g = _mk_group(db, uid_a, [uid_a], status="active", started=future, ended=None); db.commit(); gid = g.id
    assert client.get(f"/groups/{gid}/recap", headers=h_a).json()["group"]["duration_seconds"] == 0


def test_recap_blocked_member_excluded():
    """A member the viewer has blocked must be absent from participants, totals, and cannot be mvp."""
    uid_a, h_a = _auth("a@x.com", "alice")
    uid_b, _ = _auth("b@x.com", "bob")
    with SessionLocal() as db:
        g = _mk_group(db, uid_a, [uid_a, uid_b])
        a1 = _activity(db, uid_a, WIN_START + timedelta(minutes=5), 1000, aid="a1")
        b1 = _activity(db, uid_b, WIN_START + timedelta(minutes=5), 5000, aid="b1")
        # bob has more captures (would be mvp without block)
        _capture(db, uid_a, a1, "ca1"); _capture(db, uid_b, b1, "cb1"); _capture(db, uid_b, b1, "cb2")
        db.commit(); gid = g.id
    # alice blocks bob via the moderation endpoint
    client.post("/moderation/block", json={"user_id": uid_b}, headers=h_a)
    body = client.get(f"/groups/{gid}/recap", headers=h_a).json()
    user_ids_in_recap = {p["user_id"] for p in body["participants"]}
    assert uid_b not in user_ids_in_recap
    # totals must reflect only alice
    assert body["totals"]["member_count"] == 1
    assert body["totals"]["captures"] == 1  # only alice's capture
    # mvp must not be bob
    assert body["mvp"] == uid_a


def test_recap_includes_member_who_left_after_run():
    """A member who ran the full event and then left the group must appear in the
    recap with their contributions intact (historical-member fix)."""
    uid_a, h_a = _auth("a@x.com", "alice")
    uid_b, h_b = _auth("b@x.com", "bob")
    with SessionLocal() as db:
        g = _mk_group(db, uid_a, [uid_a, uid_b])
        # bob runs during the window
        b1 = _activity(db, uid_b, WIN_START + timedelta(minutes=10), 800, aid="b1")
        _capture(db, uid_b, b1, "cellB1")
        db.commit()
        gid = g.id
    # bob leaves after the group finishes
    client.post(f"/groups/{gid}/leave", headers=h_b)
    # alice (still a member) views the recap
    body = client.get(f"/groups/{gid}/recap", headers=h_a).json()
    parts = {p["user_id"]: p for p in body["participants"]}
    assert uid_b in parts, "bob must appear in recap even though he left after the run"
    assert parts[uid_b]["distance_m"] == 800.0
    assert parts[uid_b]["captures"] == 1
    assert body["totals"]["member_count"] == 2
    assert body["mvp"] == uid_b  # bob has the only capture


def test_recap_all_blocked_empty():
    """When the only other member is blocked they vanish from the viewer's recap;
    the viewer still sees themselves (member_count 1), captures 0, mvp None."""
    uid_a, h_a = _auth("a@x.com", "alice")
    uid_b, _ = _auth("b@x.com", "bob")
    with SessionLocal() as db:
        # group with only bob as member (alice is not a member herself here)
        # Actually we need alice to be a member too for access; alice blocks bob
        g = _mk_group(db, uid_a, [uid_a, uid_b])
        b1 = _activity(db, uid_b, WIN_START + timedelta(minutes=5), 5000, aid="b1")
        _capture(db, uid_b, b1, "cb1")
        db.commit(); gid = g.id
    # alice blocks bob — bob must vanish from alice's recap view
    client.post("/moderation/block", json={"user_id": uid_b}, headers=h_a)
    body = client.get(f"/groups/{gid}/recap", headers=h_a).json()
    # alice herself appears (0 distance/captures), bob is filtered
    parts = {p["user_id"]: p for p in body["participants"]}
    assert uid_b not in parts
    assert body["totals"]["member_count"] == 1  # only alice
    assert body["totals"]["captures"] == 0
    assert body["mvp"] is None


def test_recap_co_captures_scoped_to_group():
    """A GroupCaptureCredit for a DIFFERENT group_id must not count toward this group's recap."""
    uid_a, h_a = _auth("a@x.com", "alice")
    with SessionLocal() as db:
        g = _mk_group(db, uid_a, [uid_a])
        # a second group with a distinct invite_code (avoid the UNIQUE collision _mk_group would cause)
        other = RunGroup(name="Other", creator_id=uid_a, status="finished",
                         invite_code="other-inv", started_at=WIN_START, ended_at=WIN_END)
        db.add(other); db.flush()
        db.add(GroupCaptureCredit(capture_event_id=1, co_user_id=uid_a, group_id=g.id, h3_cell_id="cx"))
        db.add(GroupCaptureCredit(capture_event_id=2, co_user_id=uid_a, group_id=other.id, h3_cell_id="cy"))
        db.commit(); gid = g.id
    body = client.get(f"/groups/{gid}/recap", headers=h_a).json()
    parts = {p["user_id"]: p for p in body["participants"]}
    assert parts[uid_a]["co_captures"] == 1   # only the credit for THIS group


def test_recap_active_group_smoke():
    """An active group (no ended_at) returns a 200 recap windowed to now, with participants."""
    uid_a, h_a = _auth("a@x.com", "alice")
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        g = _mk_group(db, uid_a, [uid_a], status="active", started=now - timedelta(minutes=30), ended=None)
        _activity(db, uid_a, now - timedelta(minutes=10), 1500, aid="live1")
        db.commit(); gid = g.id
    resp = client.get(f"/groups/{gid}/recap", headers=h_a)
    assert resp.status_code == 200
    body = resp.json()
    assert body["group"]["status"] == "active" and body["group"]["ended_at"] is None
    assert {p["user_id"] for p in body["participants"]} == {uid_a}
    assert body["participants"][0]["distance_m"] == 1500.0
