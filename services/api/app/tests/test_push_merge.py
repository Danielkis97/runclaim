from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import NotificationLog
from app.db.session import SessionLocal, engine
from app.main import app
from app.services.push import send_to_user

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    os.environ["PUSH_BACKEND"] = "console"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _register() -> str:
    body = client.post(
        "/auth/register",
        json={"email": "alice@example.com", "username": "alice", "password": "password123", "age_confirmed": True},
    ).json()
    return body["user"]["id"]


def test_two_kudos_in_window_merge_into_one_row():
    user_id = _register()
    with SessionLocal() as db:
        send_to_user(db, user_id, "Kudos von Bob", "Lass den Streak nicht abreißen.", category="kudos")
        send_to_user(db, user_id, "Kudos von Carol", "Stark gelaufen.", category="kudos")
    with SessionLocal() as db:
        rows = db.query(NotificationLog).filter(NotificationLog.user_id == user_id).all()
        assert len(rows) == 1
        assert "(x2)" in rows[0].title
        # Body is replaced with the latest message so the freshest context wins.
        assert "Stark gelaufen" in rows[0].body


def test_third_message_increments_count():
    user_id = _register()
    with SessionLocal() as db:
        send_to_user(db, user_id, "Kudos A", "msg", category="kudos")
        send_to_user(db, user_id, "Kudos B", "msg", category="kudos")
        send_to_user(db, user_id, "Kudos C", "msg", category="kudos")
    with SessionLocal() as db:
        rows = db.query(NotificationLog).all()
        assert len(rows) == 1
        assert "(x3)" in rows[0].title


def test_merge_does_not_combine_across_categories():
    user_id = _register()
    with SessionLocal() as db:
        send_to_user(db, user_id, "Kudos", "x", category="kudos")
        send_to_user(db, user_id, "Achievement", "y", category="achievement")
    with SessionLocal() as db:
        rows = db.query(NotificationLog).all()
        assert len(rows) == 2


def test_merge_ignores_read_rows():
    user_id = _register()
    with SessionLocal() as db:
        send_to_user(db, user_id, "First kudos", "x", category="kudos")
        # Mark first row read
        row = db.query(NotificationLog).first()
        row.read_at = datetime.now(timezone.utc)
        db.commit()
    with SessionLocal() as db:
        send_to_user(db, user_id, "Second kudos", "y", category="kudos")
    with SessionLocal() as db:
        rows = db.query(NotificationLog).all()
        assert len(rows) == 2  # the second one is a fresh unread row


def test_merge_window_expires():
    user_id = _register()
    with SessionLocal() as db:
        send_to_user(db, user_id, "Kudos", "x", category="kudos")
        # Backdate to 30 minutes ago — outside the 5 min merge window.
        row = db.query(NotificationLog).first()
        row.created_at = datetime.now(timezone.utc) - timedelta(minutes=30)
        db.commit()
    with SessionLocal() as db:
        send_to_user(db, user_id, "Kudos", "y", category="kudos")
    with SessionLocal() as db:
        rows = db.query(NotificationLog).all()
        assert len(rows) == 2


def test_non_mergeable_category_never_merges():
    user_id = _register()
    with SessionLocal() as db:
        send_to_user(db, user_id, "Attack", "x", category="territory_attack")
        send_to_user(db, user_id, "Attack", "y", category="territory_attack")
    with SessionLocal() as db:
        rows = db.query(NotificationLog).all()
        assert len(rows) == 2
