from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, PrivacyZoneModel, User, ZoneCellModel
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


def register(email: str = "u@example.com", username: str = "runner", password: str = "password123") -> dict:
    return client.post("/auth/register", json={"email": email, "username": username, "password": password, "age_confirmed": True}).json()


def headers_for(email: str = "u@example.com", username: str = "runner", password: str = "password123") -> dict[str, str]:
    token = register(email, username, password)["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_patch_me_updates_display_name():
    h = headers_for()
    response = client.patch("/auth/me", json={"display_name": "Updated Name"}, headers=h)
    assert response.status_code == 200
    assert response.json()["display_name"] == "Updated Name"
    assert client.get("/auth/me", headers=h).json()["display_name"] == "Updated Name"


def test_patch_me_updates_email():
    h = headers_for("orig@example.com", "renamer")
    response = client.patch("/auth/me", json={"email": "new@example.com"}, headers=h)
    assert response.status_code == 200
    assert response.json()["email"] == "new@example.com"


def test_patch_me_updates_username():
    h = headers_for("name@example.com", "oldname")
    response = client.patch("/auth/me", json={"username": "newname"}, headers=h)
    assert response.status_code == 200
    assert response.json()["username"] == "newname"


def test_patch_me_duplicate_email_returns_409():
    register("other@example.com", "other")
    h = headers_for("me@example.com", "meuser")
    response = client.patch("/auth/me", json={"email": "other@example.com"}, headers=h)
    assert response.status_code == 409


def test_patch_me_duplicate_username_returns_409():
    register("a@example.com", "taken")
    h = headers_for("b@example.com", "free")
    response = client.patch("/auth/me", json={"username": "taken"}, headers=h)
    assert response.status_code == 409


def test_patch_me_keeping_own_email_is_noop():
    h = headers_for("self@example.com", "selfuser")
    response = client.patch("/auth/me", json={"email": "self@example.com"}, headers=h)
    assert response.status_code == 200
    assert response.json()["email"] == "self@example.com"


def test_patch_me_requires_authentication():
    response = client.patch("/auth/me", json={"display_name": "Whatever"})
    assert response.status_code == 401


def test_new_user_has_onboarding_incomplete():
    body = register("fresh@example.com", "freshrunner")
    assert body["user"]["onboarding_complete"] is False


def test_patch_me_marks_onboarding_complete():
    h = headers_for("ob@example.com", "obrunner")
    response = client.patch("/auth/me", json={"onboarding_complete": True, "movement_level": "casual_runner"}, headers=h)
    assert response.status_code == 200
    assert response.json()["onboarding_complete"] is True
    assert response.json()["movement_level"] == "casual_runner"
    me = client.get("/auth/me", headers=h).json()
    assert me["onboarding_complete"] is True
    assert me["movement_level"] == "casual_runner"


def test_onboarding_state_survives_relogin():
    register("persist@example.com", "persist", "password123")
    token = client.post("/auth/login", json={"email": "persist@example.com", "password": "password123"}).json()["access_token"]
    client.patch("/auth/me", json={"onboarding_complete": True, "movement_level": "competitive"}, headers={"Authorization": f"Bearer {token}"})
    # Pretend a second device signs in.
    token2 = client.post("/auth/login", json={"email": "persist@example.com", "password": "password123"}).json()["access_token"]
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {token2}"}).json()
    assert me["onboarding_complete"] is True
    assert me["movement_level"] == "competitive"


def test_patch_me_persists_privacy_defaults_and_tracking_profile():
    h = headers_for("pref@example.com", "prefuser")
    response = client.patch(
        "/auth/me",
        json={
            "privacy_defaults": {
                "hideStartEnd": False,
                "publicRoute": True,
                "territoryPublicAnonymized": False,
            },
            "tracking_profile": "high_accuracy",
        },
        headers=h,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["tracking_profile"] == "high_accuracy"
    assert body["privacy_defaults"] == {
        "hideStartEnd": False,
        "publicRoute": True,
        "territoryPublicAnonymized": False,
    }


def test_patch_me_persists_avatar_url():
    h = headers_for("av@example.com", "avuser")
    data_uri = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD/2Q=="
    response = client.patch("/auth/me", json={"avatar_url": data_uri}, headers=h)
    assert response.status_code == 200
    assert response.json()["avatar_url"] == data_uri
    me = client.get("/auth/me", headers=h).json()
    assert me["avatar_url"] == data_uri


def test_patch_me_clears_avatar_with_empty_string():
    h = headers_for("clear@example.com", "clearuser")
    client.patch("/auth/me", json={"avatar_url": "data:image/jpeg;base64,abc"}, headers=h)
    response = client.patch("/auth/me", json={"avatar_url": ""}, headers=h)
    assert response.status_code == 200
    assert response.json()["avatar_url"] is None


def test_profile_settings_survive_relogin():
    register("settings@example.com", "settings", "password123")
    token1 = client.post("/auth/login", json={"email": "settings@example.com", "password": "password123"}).json()["access_token"]
    client.patch(
        "/auth/me",
        json={
            "tracking_profile": "battery_saver",
            "privacy_defaults": {"hideStartEnd": True, "publicRoute": False, "territoryPublicAnonymized": True},
        },
        headers={"Authorization": f"Bearer {token1}"},
    )
    token2 = client.post("/auth/login", json={"email": "settings@example.com", "password": "password123"}).json()["access_token"]
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {token2}"}).json()
    assert me["tracking_profile"] == "battery_saver"
    assert me["privacy_defaults"]["hideStartEnd"] is True


def test_register_rejects_without_age_confirmation():
    response = client.post(
        "/auth/register",
        json={"email": "young@example.com", "username": "young", "password": "password123", "age_confirmed": False},
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "age_confirmation_required"


def test_register_rejects_missing_age_confirmation():
    response = client.post(
        "/auth/register",
        json={"email": "missing@example.com", "username": "missing", "password": "password123"},
    )
    assert response.status_code == 400


def test_export_returns_user_data_as_json_attachment():
    h = headers_for("exp@example.com", "expuser")
    response = client.get("/auth/me/export", headers=h)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    assert "attachment" in response.headers["content-disposition"]
    body = response.json()
    assert body["schema_version"] == 3
    assert body["user"]["email"] == "exp@example.com"
    assert "activities" in body
    assert "gps_points" in body
    assert "privacy_zones" in body
    # The export carries the social graph + user-generated content so the access
    # export matches what account deletion erases.
    for section in ("friendships", "blocked_users", "reports_filed", "kudos_given",
                    "saved_routes", "planned_workouts", "activity_tags", "notifications",
                    "beta_feedback", "push_tokens", "challenges_created", "group_memberships",
                    "groups_created", "group_capture_credits"):
        assert section in body, f"missing export section: {section}"


def test_export_serializes_null_datetimes_as_null_not_now():
    # A GDPR export must not fabricate a timestamp for a NULL column — an unread
    # notification's read_at must export as null, not the export time.
    from app.db.models import NotificationLog

    reg = register("nulltime@example.com", "nulltimer")
    h = {"Authorization": f"Bearer {reg['access_token']}"}
    uid = reg["user"]["id"]
    with SessionLocal() as db:
        db.add(NotificationLog(user_id=uid, category="kudos", title="t", body="b"))  # read_at defaults to None
        db.commit()
    body = client.get("/auth/me/export", headers=h).json()
    assert body["notifications"], "expected the seeded notification in the export"
    assert body["notifications"][0]["read_at"] is None


def test_export_includes_groups_created_and_co_capture_credits():
    """[wave3-#7/#8] delete_user() erases the user's created groups and their
    co-capture credits, so the access export (Art. 15) must surface them too."""
    from app.db.models import RunGroup, GroupCaptureCredit

    h = headers_for("gx@example.com", "gxuser")
    uid = client.get("/auth/me", headers=h).json()["id"]
    with SessionLocal() as db:
        db.add(RunGroup(name="My Crew", creator_id=uid, status="lobby", invite_code="INV12345"))
        db.flush()
        # A co-capture credit this user RECEIVED (co_user_id == uid).
        db.add(GroupCaptureCredit(capture_event_id=1, co_user_id=uid, group_id=1, h3_cell_id="cellX"))
        db.commit()

    body = client.get("/auth/me/export", headers=h).json()
    assert any(g["name"] == "My Crew" for g in body["groups_created"])
    assert any(c["co_user_id"] == uid and c["h3_cell_id"] == "cellX" for c in body["group_capture_credits"])


def test_export_capture_events_include_full_record():
    """A capture event the user authored must export its complete record —
    id, capture_score, season_id and capture_mode were previously dropped,
    leaving the GDPR Art. 20 capture history incomplete."""
    from app.db.models import CaptureEventModel

    reg = register("capexp@example.com", "capexp")
    h = {"Authorization": f"Bearer {reg['access_token']}"}
    uid = reg["user"]["id"]
    with SessionLocal() as db:
        db.add(CaptureEventModel(
            activity_id="capexp-act", user_id=uid, h3_cell_id="cellCap",
            previous_owner_id=None, new_owner_id=uid, capture_type="neutral",
            capture_score=72.5, points_awarded=10, capture_mode="touch",
        ))
        db.commit()
    body = client.get("/auth/me/export", headers=h).json()
    assert body["capture_events"], "expected the seeded capture event in the export"
    event = next(c for c in body["capture_events"] if c["h3_cell_id"] == "cellCap")
    assert event["capture_score"] == 72.5
    assert event["capture_mode"] == "touch"
    assert event["points_awarded"] == 10
    assert "id" in event and "season_id" in event


def test_export_requires_authentication():
    assert client.get("/auth/me/export").status_code == 401


def test_anonymous_leaderboard_toggle_round_trips():
    h = headers_for("anon@example.com", "anonuser")
    response = client.patch("/auth/me", json={"anonymous_leaderboard": True}, headers=h)
    assert response.status_code == 200
    assert response.json()["anonymous_leaderboard"] is True
    assert client.get("/auth/me", headers=h).json()["anonymous_leaderboard"] is True
    response = client.patch("/auth/me", json={"anonymous_leaderboard": False}, headers=h)
    assert response.json()["anonymous_leaderboard"] is False


def test_register_rejects_invalid_email_format():
    response = client.post("/auth/register", json={"email": "not-an-email", "username": "newuser", "password": "password123", "age_confirmed": True})
    assert response.status_code == 422
    assert any(detail["loc"][-1] == "email" for detail in response.json()["detail"])


def test_patch_me_rejects_invalid_email_format():
    h = headers_for("valid@example.com", "validuser")
    response = client.patch("/auth/me", json={"email": "still-not-an-email"}, headers=h)
    assert response.status_code == 422


def test_patch_me_updated_at_advances():
    h = headers_for()
    before = _user_updated_at("u@example.com")
    client.patch("/auth/me", json={"display_name": "Bumped"}, headers=h)
    after = _user_updated_at("u@example.com")
    assert after >= before


def test_change_password_with_wrong_old_returns_400():
    h = headers_for()
    response = client.post("/auth/change-password", json={"old_password": "wrong", "new_password": "newpassword1"}, headers=h)
    assert response.status_code == 400


def test_change_password_with_correct_old_succeeds():
    h = headers_for("pw@example.com", "pwuser", "oldpassword1")
    response = client.post("/auth/change-password", json={"old_password": "oldpassword1", "new_password": "newpassword1"}, headers=h)
    assert response.status_code == 200
    assert client.post("/auth/login", json={"email": "pw@example.com", "password": "oldpassword1"}).status_code == 401
    assert client.post("/auth/login", json={"email": "pw@example.com", "password": "newpassword1"}).status_code == 200


def test_change_password_short_new_rejected_by_validation():
    h = headers_for()
    response = client.post("/auth/change-password", json={"old_password": "password123", "new_password": "short"}, headers=h)
    assert response.status_code == 422


def test_change_password_requires_authentication():
    response = client.post("/auth/change-password", json={"old_password": "x", "new_password": "newpassword1"})
    assert response.status_code == 401


def test_delete_me_returns_204():
    h = headers_for("del@example.com", "delme")
    response = client.delete("/auth/me", headers=h)
    assert response.status_code == 204


def test_delete_me_removes_user_from_db():
    h = headers_for("gone@example.com", "gone")
    client.delete("/auth/me", headers=h)
    with SessionLocal() as db:
        assert db.query(User).filter(User.email == "gone@example.com").first() is None


def test_delete_me_blocks_subsequent_login():
    h = headers_for("bye@example.com", "byeuser")
    client.delete("/auth/me", headers=h)
    response = client.post("/auth/login", json={"email": "bye@example.com", "password": "password123"})
    assert response.status_code == 401


def test_delete_me_cascades_activities():
    h = headers_for("with@example.com", "withact")
    _seed_activity(db_email="with@example.com")
    with SessionLocal() as db:
        assert db.query(Activity).count() == 1
    client.delete("/auth/me", headers=h)
    with SessionLocal() as db:
        assert db.query(Activity).count() == 0


def test_delete_me_does_not_touch_other_users_data():
    h_keep = headers_for("keep@example.com", "keep")
    _seed_activity(db_email="keep@example.com", activity_id="keep-activity")
    h_del = headers_for("del2@example.com", "del2")
    _seed_activity(db_email="del2@example.com", activity_id="del2-activity")
    client.delete("/auth/me", headers=h_del)
    with SessionLocal() as db:
        remaining = {a.id for a in db.query(Activity).all()}
        assert remaining == {"keep-activity"}


def test_delete_me_sets_owned_cell_to_neutral():
    h = headers_for("owner@example.com", "owner")
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "owner@example.com").first()
        db.add(ZoneCellModel(h3_cell_id="cell-keep", owner_user_id=user.id, status="protected", base_value=1, current_multiplier=1, lifetime_owner_count=1))
        db.commit()
    client.delete("/auth/me", headers=h)
    with SessionLocal() as db:
        cell = db.get(ZoneCellModel, "cell-keep")
        assert cell is not None
        assert cell.owner_user_id is None
        assert cell.status == "neutral"


def test_delete_me_removes_privacy_zones():
    h = headers_for("priv@example.com", "priv")
    client.post("/privacy-zones", json={"center_lat": 52.5, "center_lng": 13.4, "radius_m": 500, "type": "home", "public_claims_allowed": False}, headers=h)
    with SessionLocal() as db:
        assert db.query(PrivacyZoneModel).count() == 1
    client.delete("/auth/me", headers=h)
    with SessionLocal() as db:
        assert db.query(PrivacyZoneModel).count() == 0


def test_delete_me_requires_authentication():
    assert client.delete("/auth/me").status_code == 401


def _user_updated_at(email: str):
    with SessionLocal() as db:
        return db.query(User).filter(User.email == email).first().updated_at


def _seed_activity(db_email: str, activity_id: str = "seeded-activity") -> None:
    from datetime import datetime, timezone

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == db_email).first()
        db.add(
            Activity(
                id=activity_id,
                user_id=user.id,
                type="walk",
                started_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
                ended_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
                duration_seconds=0,
                moving_duration_seconds=0,
                distance_m=0.0,
                avg_speed_kmh=0.0,
                max_speed_kmh=0.0,
                avg_pace_sec_km=0,
                pause_ratio=0.0,
                gps_quality_score=0.0,
                anti_cheat_score=0,
                claim_integrity=0.0,
                is_valid_for_capture=False,
                analysis_status="valid_activity_no_capture",
            )
        )
        db.commit()
