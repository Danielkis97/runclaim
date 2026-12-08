from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import AccountDeletionToken, Activity, User
from app.db.session import SessionLocal, engine
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    os.environ["EMAIL_BACKEND"] = "console"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _auth(email: str = "del@example.com", username: str = "deluser") -> tuple[dict, str]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}, body["user"]["id"]


def test_request_deletion_issues_token_and_returns_202():
    h, user_id = _auth()
    response = client.post("/auth/me/request-deletion", headers=h)
    assert response.status_code == 202
    with SessionLocal() as db:
        tokens = db.query(AccountDeletionToken).filter(AccountDeletionToken.user_id == user_id).all()
        assert len(tokens) == 1


def test_request_deletion_requires_authentication():
    assert client.post("/auth/me/request-deletion").status_code == 401


def test_confirm_deletion_with_valid_token_removes_account():
    h, user_id = _auth("confirm@example.com", "confirmer")
    client.post("/auth/me/request-deletion", headers=h)
    with SessionLocal() as db:
        token = db.query(AccountDeletionToken).filter(AccountDeletionToken.user_id == user_id).first().token
    response = client.post("/auth/me/confirm-deletion", json={"token": token}, headers=h)
    assert response.status_code == 204
    with SessionLocal() as db:
        assert db.query(User).filter(User.id == user_id).first() is None


def test_confirm_deletion_rejects_token_from_another_user():
    h_alice, alice_id = _auth("alice@example.com", "alicedel")
    h_bob, _ = _auth("bob@example.com", "bobdel")
    client.post("/auth/me/request-deletion", headers=h_alice)
    with SessionLocal() as db:
        token = db.query(AccountDeletionToken).filter(AccountDeletionToken.user_id == alice_id).first().token
    # Bob tries to use Alice's token while authenticated as himself.
    response = client.post("/auth/me/confirm-deletion", json={"token": token}, headers=h_bob)
    assert response.status_code == 400
    with SessionLocal() as db:
        assert db.query(User).filter(User.email == "alice@example.com").first() is not None


def test_confirm_deletion_rejects_expired_token():
    h, user_id = _auth("exp@example.com", "expdel")
    client.post("/auth/me/request-deletion", headers=h)
    with SessionLocal() as db:
        row = db.query(AccountDeletionToken).filter(AccountDeletionToken.user_id == user_id).first()
        row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
        db.commit()
        token = row.token
    response = client.post("/auth/me/confirm-deletion", json={"token": token}, headers=h)
    assert response.status_code == 400


def test_confirm_deletion_cascades_activities():
    h, user_id = _auth("cascade@example.com", "cascade")
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        db.add(
            Activity(
                id="del-act-1",
                user_id=user_id,
                type="jog",
                started_at=now,
                ended_at=now,
                duration_seconds=60,
                moving_duration_seconds=60,
                distance_m=200,
                avg_speed_kmh=12,
                max_speed_kmh=15,
                avg_pace_sec_km=300,
                pause_ratio=0,
                gps_quality_score=0.9,
                anti_cheat_score=95,
                claim_integrity=0.7,
                is_valid_for_capture=True,
                analysis_status="valid_capture",
            )
        )
        db.commit()
    client.post("/auth/me/request-deletion", headers=h)
    with SessionLocal() as db:
        token = db.query(AccountDeletionToken).filter(AccountDeletionToken.user_id == user_id).first().token
    client.post("/auth/me/confirm-deletion", json={"token": token}, headers=h)
    with SessionLocal() as db:
        assert db.query(Activity).filter(Activity.user_id == user_id).count() == 0


def test_confirm_deletion_purges_all_user_referencing_tables():
    # Regression: account deletion must remove EVERY row that references the
    # user, not just the handful the cascade happened to cover. SQLite doesn't
    # enforce FK cascades, so any table missing from delete_user() would leave
    # orphaned personal data (incl. Strava OAuth tokens) behind after deletion.
    from datetime import date

    from app.db.models import (
        ActivityTag, BetaFeedback, Friendship, LivePosition, NotificationLog,
        PlannedWorkout, RunGroup, RunGroupMember, SavedRoute, SpectatorRequest,
        StravaLink, UserBlock, UserChallenge, UserChallengeMember, UserReport,
    )

    h, user_id = _auth("purge@example.com", "purger")
    _, other_id = _auth("peer@example.com", "peer")
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        db.add_all([
            Friendship(requester_id=user_id, addressee_id=other_id, status="accepted"),
            UserBlock(blocker_id=user_id, blocked_id=other_id),
            UserReport(reporter_id=user_id, reported_id=other_id, reason="spam"),
            SpectatorRequest(requester_id=user_id, runner_id=other_id, status="accepted"),
            NotificationLog(user_id=user_id, category="kudos", title="t", body="b"),
            BetaFeedback(user_id=user_id, note="secret feedback"),
            SavedRoute(user_id=user_id, name="r", polyline_json="[]", distance_m=1.0),
            PlannedWorkout(user_id=user_id, scheduled_date=date(2026, 6, 5), workout_type="easy"),
            LivePosition(user_id=user_id, activity_id="x", lat=1.0, lng=1.0),
            StravaLink(user_id=user_id, athlete_id="ath-1", access_token="enc", refresh_token="enc", expires_at=now + timedelta(days=1)),
            Activity(
                id="purge-act", user_id=user_id, type="jog", started_at=now, ended_at=now,
                duration_seconds=60, moving_duration_seconds=60, distance_m=100, avg_speed_kmh=10,
                max_speed_kmh=12, avg_pace_sec_km=300, pause_ratio=0, gps_quality_score=0.9,
                anti_cheat_score=95, claim_integrity=0.7, is_valid_for_capture=True, analysis_status="valid_capture",
            ),
        ])
        db.commit()
        db.add(ActivityTag(activity_id="purge-act", user_id=user_id, name="tempo"))
        grp = RunGroup(name="g", creator_id=user_id, invite_code="PURGE1")
        chl = UserChallenge(creator_id=user_id, title="c", metric="captures", target=5, starts_at=now, ends_at=now + timedelta(days=7))
        db.add_all([grp, chl])
        db.commit()
        db.add_all([
            RunGroupMember(group_id=grp.id, user_id=user_id),
            UserChallengeMember(challenge_id=chl.id, user_id=user_id),
        ])
        db.commit()

    client.post("/auth/me/request-deletion", headers=h)
    with SessionLocal() as db:
        token = db.query(AccountDeletionToken).filter(AccountDeletionToken.user_id == user_id).first().token
    assert client.post("/auth/me/confirm-deletion", json={"token": token}, headers=h).status_code == 204

    with SessionLocal() as db:
        assert db.query(User).filter(User.id == user_id).first() is None
        remaining = {
            "Friendship": db.query(Friendship).filter((Friendship.requester_id == user_id) | (Friendship.addressee_id == user_id)).count(),
            "UserBlock": db.query(UserBlock).filter((UserBlock.blocker_id == user_id) | (UserBlock.blocked_id == user_id)).count(),
            "UserReport": db.query(UserReport).filter((UserReport.reporter_id == user_id) | (UserReport.reported_id == user_id)).count(),
            "SpectatorRequest": db.query(SpectatorRequest).filter((SpectatorRequest.requester_id == user_id) | (SpectatorRequest.runner_id == user_id)).count(),
            "NotificationLog": db.query(NotificationLog).filter(NotificationLog.user_id == user_id).count(),
            "BetaFeedback": db.query(BetaFeedback).filter(BetaFeedback.user_id == user_id).count(),
            "SavedRoute": db.query(SavedRoute).filter(SavedRoute.user_id == user_id).count(),
            "PlannedWorkout": db.query(PlannedWorkout).filter(PlannedWorkout.user_id == user_id).count(),
            "LivePosition": db.query(LivePosition).filter(LivePosition.user_id == user_id).count(),
            "StravaLink": db.query(StravaLink).filter(StravaLink.user_id == user_id).count(),
            "ActivityTag": db.query(ActivityTag).filter(ActivityTag.user_id == user_id).count(),
            "RunGroup": db.query(RunGroup).filter(RunGroup.creator_id == user_id).count(),
            "RunGroupMember": db.query(RunGroupMember).filter(RunGroupMember.user_id == user_id).count(),
            "UserChallenge": db.query(UserChallenge).filter(UserChallenge.creator_id == user_id).count(),
            "UserChallengeMember": db.query(UserChallengeMember).filter(UserChallengeMember.user_id == user_id).count(),
        }
    assert remaining == {k: 0 for k in remaining}, f"orphaned rows after deletion: { {k: v for k, v in remaining.items() if v} }"


def test_deletion_scrubs_orphaned_capture_event_owner_references():
    # Regression: CaptureEventModel.previous_owner_id / new_owner_id are plain
    # String columns (no FK, no cascade). When the deleted user was the prior or
    # resulting owner on ANOTHER user's capture event, the user_id-only delete
    # left a dangling reference to the now-gone account. A takeover record keeps
    # the other user's row but nulls the pointer; a no-transfer (blocked) record
    # naming the deleted user is removed.
    from app.db.models import CaptureEventModel

    h_alice, alice_id = _auth("alicecap@example.com", "alicecap")
    _, bob_id = _auth("bobcap@example.com", "bobcap")
    with SessionLocal() as db:
        # Bob took over a cell Alice owned.
        db.add(CaptureEventModel(
            activity_id="bob-act", user_id=bob_id, h3_cell_id="cell-takeover",
            previous_owner_id=alice_id, new_owner_id=bob_id, capture_type="takeover",
            capture_score=80.0, points_awarded=15, capture_mode="loop",
        ))
        # Bob was blocked on Alice's still-protected cell (ownership unchanged).
        db.add(CaptureEventModel(
            activity_id="bob-act", user_id=bob_id, h3_cell_id="cell-blocked",
            previous_owner_id=alice_id, new_owner_id=alice_id, capture_type="blocked_protected",
            capture_score=80.0, points_awarded=0, capture_mode="loop",
        ))
        db.commit()

    client.post("/auth/me/request-deletion", headers=h_alice)
    with SessionLocal() as db:
        token = db.query(AccountDeletionToken).filter(AccountDeletionToken.user_id == alice_id).first().token
    assert client.post("/auth/me/confirm-deletion", json={"token": token}, headers=h_alice).status_code == 204

    with SessionLocal() as db:
        # No row anywhere still names the deleted user.
        assert db.query(CaptureEventModel).filter(CaptureEventModel.previous_owner_id == alice_id).count() == 0
        assert db.query(CaptureEventModel).filter(CaptureEventModel.new_owner_id == alice_id).count() == 0
        # Bob's takeover record survives, with the stale pointer nulled.
        takeover = db.query(CaptureEventModel).filter(CaptureEventModel.h3_cell_id == "cell-takeover").one()
        assert takeover.user_id == bob_id and takeover.previous_owner_id is None
        # The blocked no-transfer record (named only the deleted user) is gone.
        assert db.query(CaptureEventModel).filter(CaptureEventModel.h3_cell_id == "cell-blocked").count() == 0


def test_oauth_only_user_without_email_falls_back_to_direct_delete():
    # Construct an OAuth-only user with email=None by going through the
    # stub OAuth flow. Then patch the email out and request deletion: since
    # there's no inbox to send a confirmation to, we delete immediately.
    body = client.post(
        "/auth/oauth/apple",
        json={"id_token": "stub:nomail@example.com:apple-sub-nomail"},
    ).json()
    h = {"Authorization": f"Bearer {body['access_token']}"}
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "nomail@example.com").first()
        user.email = None
        db.commit()
    response = client.post("/auth/me/request-deletion", headers=h)
    assert response.status_code == 202
    with SessionLocal() as db:
        # User is gone — fallback path ran the direct delete.
        assert db.query(User).filter(User.oauth_subject == "apple-sub-nomail").first() is None


def test_legacy_delete_endpoint_still_works():
    h, user_id = _auth("legacy@example.com", "legacy")
    response = client.delete("/auth/me", headers=h)
    assert response.status_code == 204
    with SessionLocal() as db:
        assert db.query(User).filter(User.id == user_id).first() is None


def test_deleting_account_clears_pending_deletion_tokens():
    h, user_id = _auth("clean@example.com", "clean")
    client.post("/auth/me/request-deletion", headers=h)
    with SessionLocal() as db:
        assert db.query(AccountDeletionToken).filter(AccountDeletionToken.user_id == user_id).count() == 1
    client.delete("/auth/me", headers=h)
    with SessionLocal() as db:
        assert db.query(AccountDeletionToken).count() == 0
