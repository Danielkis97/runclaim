from __future__ import annotations

import os
from datetime import datetime, timezone
from unittest import mock

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import PushToken, User
from app.db.session import SessionLocal, engine
from app.main import app
from app.services import push as push_service

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    os.environ["PUSH_BACKEND"] = "console"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _auth(email: str = "p@example.com", username: str = "puser") -> tuple[dict, str]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}, body["user"]["id"]


def test_register_creates_push_token():
    h, user_id = _auth()
    response = client.post("/notifications/register", json={"expo_token": "ExponentPushToken[abc123]", "platform": "ios"}, headers=h)
    assert response.status_code == 204
    with SessionLocal() as db:
        tokens = db.query(PushToken).filter(PushToken.user_id == user_id).all()
        assert len(tokens) == 1
        assert tokens[0].platform == "ios"


def test_register_is_idempotent_on_same_token():
    h, user_id = _auth("idem@example.com", "idemuser")
    r1 = client.post("/notifications/register", json={"expo_token": "tok-12345", "platform": "ios"}, headers=h)
    r2 = client.post("/notifications/register", json={"expo_token": "tok-12345", "platform": "ios"}, headers=h)
    assert r1.status_code == 204, r1.text
    assert r2.status_code == 204, r2.text
    with SessionLocal() as db:
        assert db.query(PushToken).filter(PushToken.user_id == user_id).count() == 1


def test_unregister_removes_token():
    h, user_id = _auth("u@example.com", "uuser")
    client.post("/notifications/register", json={"expo_token": "remove-me"}, headers=h)
    response = client.post("/notifications/unregister", json={"expo_token": "remove-me"}, headers=h)
    assert response.status_code == 204
    with SessionLocal() as db:
        assert db.query(PushToken).filter(PushToken.user_id == user_id).count() == 0


def test_register_requires_auth():
    assert client.post("/notifications/register", json={"expo_token": "x"}).status_code == 401


def test_send_to_user_with_no_tokens_is_noop(capsys):
    h, user_id = _auth("notok@example.com", "notokuser")
    with SessionLocal() as db:
        sent = push_service.send_to_user(db, user_id=user_id, title="t", body="b")
    assert sent == 0


def test_send_to_user_logs_in_console_mode(capsys):
    h, user_id = _auth("send@example.com", "senduser")
    client.post("/notifications/register", json={"expo_token": "tok-send"}, headers=h)
    with SessionLocal() as db:
        sent = push_service.send_to_user(db, user_id=user_id, title="Hello", body="World")
    assert sent == 1
    captured = capsys.readouterr()
    assert "tok-send" in captured.err
    assert "Hello" in captured.err


def test_send_to_user_hits_expo_in_prod_mode():
    h, user_id = _auth("exp@example.com", "expuser")
    client.post("/notifications/register", json={"expo_token": "tok-prod", "platform": "android"}, headers=h)
    os.environ["PUSH_BACKEND"] = "expo"
    try:
        with SessionLocal() as db:
            with mock.patch.object(push_service.httpx, "post", return_value=mock.MagicMock(status_code=200, text="ok")) as post_mock:
                push_service.send_to_user(db, user_id=user_id, title="t", body="b")
        post_mock.assert_called_once()
        (url,) = post_mock.call_args.args
        assert url == push_service.EXPO_PUSH_URL
        sent_body = post_mock.call_args.kwargs["json"]
        assert sent_body[0]["to"] == "tok-prod"
    finally:
        os.environ["PUSH_BACKEND"] = "console"


def test_takeover_triggers_victim_notification(capsys):
    # Set up two users, attacker captures a cell that victim currently owns.
    from app.services.persistent_ownership import apply_persistent_capture
    from app.db.models import ZoneCellModel

    h_v, victim_id = _auth("victim@example.com", "victim")
    h_a, attacker_id = _auth("attacker@example.com", "attacker")
    client.post("/notifications/register", json={"expo_token": "tok-victim"}, headers=h_v)

    # Manually seed a cell owned by victim, in the "vulnerable" (not
    # protected anymore) state so the attacker can take it over.
    with SessionLocal() as db:
        from datetime import timedelta
        past = datetime.now(timezone.utc) - timedelta(hours=24)
        cell = ZoneCellModel(
            h3_cell_id="contested",
            owner_user_id=victim_id,
            captured_activity_id="seed-act",
            captured_at=past,
            protected_until=past + timedelta(hours=12),
            status="vulnerable",
            base_value=1.0, current_multiplier=1.0,
            lifetime_owner_count=1,
        )
        db.add(cell)
        db.commit()

    with SessionLocal() as db:
        result = apply_persistent_capture(db, {"contested"}, set(), attacker_id, "attacker-act", capture_score=80)
    assert result.takeover_cells == 1
    captured = capsys.readouterr()
    # Console-mode push logger writes the victim's expo token to stderr.
    assert "tok-victim" in captured.err
    assert "territory_attack" in captured.err


def test_first_activity_unlocks_first_run_and_pushes(capsys):
    h, user_id = _auth("achpush@example.com", "achpushuser")
    client.post("/notifications/register", json={"expo_token": "tok-ach-1234"}, headers=h)
    # Send a minimal valid activity via the analyze endpoint. Even a tiny
    # walk crosses the "first_run" badge.
    from datetime import datetime, timezone
    payload = {
        "id": "first-act",
        "type": "walk",
        "started_at": datetime.now(timezone.utc).isoformat(),
        "ended_at": datetime.now(timezone.utc).isoformat(),
        "duration_seconds": 60,
        "distance_m": 200,
        "avg_speed_kmh": 6,
        "max_speed_kmh": 7,
        "avg_pace_sec_km": 600,
        "points": [
            {"lat": 52.5, "lng": 13.4, "timestamp": datetime.now(timezone.utc).isoformat()},
            {"lat": 52.50001, "lng": 13.40001, "timestamp": datetime.now(timezone.utc).isoformat()},
            {"lat": 52.50002, "lng": 13.40002, "timestamp": datetime.now(timezone.utc).isoformat()},
            {"lat": 52.50003, "lng": 13.40003, "timestamp": datetime.now(timezone.utc).isoformat()},
        ],
    }
    response = client.post("/activities/analyze", json=payload, headers=h)
    assert response.status_code == 200
    captured = capsys.readouterr()
    assert "tok-ach-1234" in captured.err
    assert "First Run" in captured.err or "first_run" in captured.err
    assert "achievement" in captured.err


def test_analyze_response_includes_unlocked_achievements():
    # The analyze response must carry the badges that flipped locked →
    # unlocked because of THIS run, so the post-run summary can fire the
    # cinematic AchievementUnlockModal (not just the push).
    h, user_id = _auth("achresp@example.com", "achrespuser")
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc).isoformat()
    payload = {
        "id": "ach-resp-act",
        "type": "walk",
        "started_at": now,
        "ended_at": now,
        "duration_seconds": 60,
        "distance_m": 200,
        "avg_speed_kmh": 6,
        "max_speed_kmh": 7,
        "avg_pace_sec_km": 600,
        "points": [
            {"lat": 52.5, "lng": 13.4, "timestamp": now},
            {"lat": 52.50001, "lng": 13.40001, "timestamp": now},
            {"lat": 52.50002, "lng": 13.40002, "timestamp": now},
            {"lat": 52.50003, "lng": 13.40003, "timestamp": now},
        ],
    }
    response = client.post("/activities/analyze", json=payload, headers=h)
    assert response.status_code == 200, response.text
    body = response.json()
    assert "unlocked_achievements" in body
    unlocked = {a["key"]: a for a in body["unlocked_achievements"]}
    assert "first_run" in unlocked
    first = unlocked["first_run"]
    assert first["title"] == "First Run"
    assert first["tier"] == "bronze"
    assert first["category"] == "general"


def test_analyze_response_no_new_achievements_on_second_run():
    # A second activity unlocks nothing new — the list must be empty so the
    # summary screen doesn't replay the celebration on every run.
    h, user_id = _auth("achresp2@example.com", "achresp2user")
    from datetime import datetime, timezone

    def _payload(aid: str) -> dict:
        now = datetime.now(timezone.utc).isoformat()
        return {
            "id": aid, "type": "walk",
            "started_at": now, "ended_at": now,
            "duration_seconds": 60, "distance_m": 200,
            "avg_speed_kmh": 6, "max_speed_kmh": 7, "avg_pace_sec_km": 600,
            "points": [
                {"lat": 52.5, "lng": 13.4, "timestamp": now},
                {"lat": 52.50001, "lng": 13.40001, "timestamp": now},
                {"lat": 52.50002, "lng": 13.40002, "timestamp": now},
                {"lat": 52.50003, "lng": 13.40003, "timestamp": now},
            ],
        }

    first = client.post("/activities/analyze", json=_payload("ach-r1"), headers=h).json()
    assert "first_run" in {a["key"] for a in first["unlocked_achievements"]}
    second = client.post("/activities/analyze", json=_payload("ach-r2"), headers=h).json()
    assert second["unlocked_achievements"] == []


def test_weekly_goal_completion_triggers_push(capsys):
    h, user_id = _auth("goal@example.com", "goaluser")
    client.post("/notifications/register", json={"expo_token": "tok-goal-1234"}, headers=h)
    # Set a tiny 100m weekly goal so the next activity definitely crosses it.
    client.patch("/auth/me", json={"weekly_distance_goal_m": 100}, headers=h)
    from datetime import datetime, timedelta, timezone
    now = datetime.now(timezone.utc)
    # ~ 50m steps so the cleaned route covers ~200m total.
    payload = {
        "id": "goal-act",
        "type": "walk",
        "started_at": now.isoformat(),
        "ended_at": (now + timedelta(minutes=2)).isoformat(),
        "duration_seconds": 120,
        "distance_m": 200,
        "avg_speed_kmh": 6,
        "max_speed_kmh": 7,
        "avg_pace_sec_km": 600,
        "points": [
            {"lat": 52.5000, "lng": 13.4000, "timestamp": now.isoformat(), "accuracy_m": 5},
            {"lat": 52.5005, "lng": 13.4000, "timestamp": (now + timedelta(seconds=30)).isoformat(), "accuracy_m": 5},
            {"lat": 52.5010, "lng": 13.4000, "timestamp": (now + timedelta(seconds=60)).isoformat(), "accuracy_m": 5},
            {"lat": 52.5015, "lng": 13.4000, "timestamp": (now + timedelta(seconds=90)).isoformat(), "accuracy_m": 5},
            {"lat": 52.5020, "lng": 13.4000, "timestamp": (now + timedelta(seconds=120)).isoformat(), "accuracy_m": 5},
        ],
    }
    client.post("/activities/analyze", json=payload, headers=h)
    captured = capsys.readouterr()
    assert "goal_completed" in captured.err
    assert "Wochenziel" in captured.err


def test_weekly_goal_not_yet_crossed_does_not_push():
    h, user_id = _auth("nope@example.com", "nopegoal")
    client.post("/notifications/register", json={"expo_token": "tok-nope-1234"}, headers=h)
    client.patch("/auth/me", json={"weekly_distance_goal_m": 100000}, headers=h)  # 100 km
    from datetime import datetime, timezone
    payload = {
        "id": "small-act", "type": "walk",
        "started_at": datetime.now(timezone.utc).isoformat(),
        "ended_at": datetime.now(timezone.utc).isoformat(),
        "duration_seconds": 60, "distance_m": 200,
        "avg_speed_kmh": 6, "max_speed_kmh": 7, "avg_pace_sec_km": 600,
        "points": [
            {"lat": 52.5, "lng": 13.4, "timestamp": datetime.now(timezone.utc).isoformat()},
            {"lat": 52.50001, "lng": 13.40001, "timestamp": datetime.now(timezone.utc).isoformat()},
            {"lat": 52.50002, "lng": 13.40002, "timestamp": datetime.now(timezone.utc).isoformat()},
            {"lat": 52.50003, "lng": 13.40003, "timestamp": datetime.now(timezone.utc).isoformat()},
        ],
    }
    # We're not testing capsys directly because the achievement-push will
    # also fire ("first_run") and write to stderr. Just assert no goal_completed
    # tag in the output.
    import io, contextlib
    buf = io.StringIO()
    with contextlib.redirect_stderr(buf):
        client.post("/activities/analyze", json=payload, headers=h)
    assert "goal_completed" not in buf.getvalue()


def test_account_deletion_cascades_push_tokens():
    h, user_id = _auth("del@example.com", "deluser")
    client.post("/notifications/register", json={"expo_token": "del-tok"}, headers=h)
    client.delete("/auth/me", headers=h)
    with SessionLocal() as db:
        assert db.query(PushToken).count() == 0
