from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, User, UserReport, ZoneCellModel, now_utc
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


def _auth(email: str, username: str, admin: bool = False) -> tuple[str, dict]:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    user_id = body["user"]["id"]
    if admin:
        with SessionLocal() as db:
            user = db.get(User, user_id)
            user.is_admin = True
            db.commit()
    return user_id, {"Authorization": f"Bearer {body['access_token']}"}


def _seed_report(db, reporter_id: str, reported_id: str, reason: str = "spam"):
    from app.db.models import now_utc
    row = UserReport(
        reporter_id=reporter_id,
        reported_id=reported_id,
        reason=reason,
        note=None,
        status="open",
        created_at=now_utc(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def test_list_reports_requires_admin():
    _, h_user = _auth("a@example.com", "alice")
    response = client.get("/moderation/admin/reports", headers=h_user)
    assert response.status_code == 403


def test_admin_list_limit_is_bounded():
    """[wave3-#11] An unbounded `limit` lets an admin force the DB to load
    millions of rows (resource exhaustion). Out-of-range values are rejected."""
    _, h_admin = _auth("admin@example.com", "admin", admin=True)
    assert client.get("/moderation/admin/reports?limit=999999999", headers=h_admin).status_code == 422
    assert client.get("/moderation/admin/reports?limit=0", headers=h_admin).status_code == 422
    assert client.get("/moderation/admin/reports?limit=50", headers=h_admin).status_code == 200
    assert client.get("/moderation/admin/beta-feedback?limit=999999999", headers=h_admin).status_code == 422


def test_admin_can_list_reports():
    user_a_id, _ = _auth("a@example.com", "alice")
    user_b_id, _ = _auth("b@example.com", "bob")
    _, h_admin = _auth("admin@example.com", "admin", admin=True)
    with SessionLocal() as db:
        _seed_report(db, user_a_id, user_b_id)
    body = client.get("/moderation/admin/reports", headers=h_admin).json()
    assert len(body["items"]) == 1
    assert body["items"][0]["reason"] == "spam"
    assert body["items"][0]["reporter_username"] == "alice"


def test_admin_marks_report_reviewed():
    user_a_id, _ = _auth("a@example.com", "alice")
    user_b_id, _ = _auth("b@example.com", "bob")
    _, h_admin = _auth("admin@example.com", "admin", admin=True)
    with SessionLocal() as db:
        report = _seed_report(db, user_a_id, user_b_id)
    response = client.patch(
        f"/moderation/admin/reports/{report.id}",
        json={"status": "reviewed"},
        headers=h_admin,
    )
    assert response.status_code == 200
    assert response.json()["status"] == "reviewed"


def test_admin_filter_by_status():
    user_a_id, _ = _auth("a@example.com", "alice")
    user_b_id, _ = _auth("b@example.com", "bob")
    _, h_admin = _auth("admin@example.com", "admin", admin=True)
    with SessionLocal() as db:
        r1 = _seed_report(db, user_a_id, user_b_id, "spam")
        r2 = _seed_report(db, user_a_id, user_b_id, "harassment")
        r2.status = "dismissed"
        db.commit()
    open_only = client.get("/moderation/admin/reports?status=open", headers=h_admin).json()
    assert len(open_only["items"]) == 1
    assert open_only["items"][0]["reason"] == "spam"


def test_admin_can_ban_user():
    """Ban must set is_banned=True and keep the row (soft-ban semantics)."""
    user_a_id, _ = _auth("a@example.com", "alice")
    _, h_admin = _auth("admin@example.com", "admin", admin=True)
    response = client.post(f"/moderation/admin/users/{user_a_id}/ban", headers=h_admin)
    assert response.status_code == 204
    with SessionLocal() as db:
        banned = db.get(User, user_a_id)
        assert banned is not None, "Soft-ban must keep the user row"
        assert banned.is_banned is True
        assert banned.banned_at is not None


def test_admin_cannot_ban_other_admin():
    other_admin_id, _ = _auth("admin2@example.com", "admin2", admin=True)
    _, h_admin = _auth("admin@example.com", "admin", admin=True)
    response = client.post(f"/moderation/admin/users/{other_admin_id}/ban", headers=h_admin)
    assert response.status_code == 400


def test_non_admin_cant_ban():
    user_a_id, _ = _auth("a@example.com", "alice")
    _, h_other = _auth("b@example.com", "bob")
    response = client.post(f"/moderation/admin/users/{user_a_id}/ban", headers=h_other)
    assert response.status_code == 403


def test_ban_user_cleans_up_cells_and_keeps_activities():
    """Ban reverts cell ownership to neutral but does NOT delete activities
    (soft-ban keeps the account row + its history intact)."""
    user_a_id, _ = _auth("a@example.com", "alice")
    _, h_admin = _auth("admin@example.com", "admin", admin=True)

    with SessionLocal() as db:
        # Give user a ZoneCell they own
        cell = ZoneCellModel(
            h3_cell_id="8a2a1072b59ffff",
            owner_user_id=user_a_id,
            status="owned",
            base_value=1.0,
            current_multiplier=1.0,
            updated_at=now_utc(),
        )
        db.add(cell)
        # Give user an Activity
        activity = Activity(
            id="act-ban-test",
            user_id=user_a_id,
            type="run",
            started_at=now_utc(),
            ended_at=now_utc(),
            duration_seconds=300,
            moving_duration_seconds=300,
            distance_m=1000.0,
            avg_speed_kmh=12,
            max_speed_kmh=15,
            avg_pace_sec_km=300,
            pause_ratio=0,
            gps_quality_score=0.9,
            anti_cheat_score=90,
            claim_integrity=0.5,
            is_valid_for_capture=True,
            analysis_status="valid_capture",
        )
        db.add(activity)
        db.commit()

    # Ban the user
    response = client.post(f"/moderation/admin/users/{user_a_id}/ban", headers=h_admin)
    assert response.status_code == 204

    with SessionLocal() as db:
        # User row must still exist (soft-ban)
        banned = db.get(User, user_a_id)
        assert banned is not None
        assert banned.is_banned is True
        assert banned.banned_at is not None
        # Cell ownership reverted to neutral/None
        refreshed_cell = db.get(ZoneCellModel, "8a2a1072b59ffff")
        assert refreshed_cell is not None
        assert refreshed_cell.owner_user_id is None
        assert refreshed_cell.status == "neutral"
        # Activity must still exist (soft-ban does NOT delete user data)
        assert db.get(Activity, "act-ban-test") is not None


def test_banned_user_cannot_login():
    """A banned user is rejected at login (403 account_banned) even with
    the correct password."""
    user_a_id, _ = _auth("a@example.com", "alice")
    _, h_admin = _auth("admin@example.com", "admin", admin=True)

    client.post(f"/moderation/admin/users/{user_a_id}/ban", headers=h_admin)

    resp = client.post("/auth/login", json={"email": "a@example.com", "password": "password123"})
    assert resp.status_code == 403
    assert resp.json()["detail"] == "account_banned"


def test_banned_user_token_rejected():
    """A pre-existing token for a banned user must no longer grant access."""
    user_a_id, h_alice = _auth("a@example.com", "alice")
    _, h_admin = _auth("admin@example.com", "admin", admin=True)

    # Verify the token works before the ban
    assert client.get("/auth/me", headers=h_alice).status_code == 200

    # Ban the user
    client.post(f"/moderation/admin/users/{user_a_id}/ban", headers=h_admin)

    # The old token must now be rejected
    resp = client.get("/auth/me", headers=h_alice)
    assert resp.status_code in {401, 403}


def test_banned_email_cannot_reregister():
    """The banned user's email stays reserved — re-registration is blocked
    with 409 email_already_registered (the ban cannot be sidestepped)."""
    user_a_id, _ = _auth("a@example.com", "alice")
    _, h_admin = _auth("admin@example.com", "admin", admin=True)

    client.post(f"/moderation/admin/users/{user_a_id}/ban", headers=h_admin)

    resp = client.post(
        "/auth/register",
        json={"email": "a@example.com", "username": "alice2", "password": "password123", "age_confirmed": True},
    )
    assert resp.status_code == 409
    assert resp.json()["detail"] == "email_already_registered"


def test_unban_restores_login():
    """After an admin unbans the user, login works again."""
    user_a_id, _ = _auth("a@example.com", "alice")
    _, h_admin = _auth("admin@example.com", "admin", admin=True)

    client.post(f"/moderation/admin/users/{user_a_id}/ban", headers=h_admin)
    # Confirm login is blocked
    assert client.post("/auth/login", json={"email": "a@example.com", "password": "password123"}).status_code == 403

    # Unban
    resp = client.post(f"/moderation/admin/users/{user_a_id}/unban", headers=h_admin)
    assert resp.status_code == 204

    # Login must work again
    login_resp = client.post("/auth/login", json={"email": "a@example.com", "password": "password123"})
    assert login_resp.status_code == 200
    assert "access_token" in login_resp.json()
