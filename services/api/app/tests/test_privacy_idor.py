from __future__ import annotations

import os
from datetime import timedelta

import h3
import pytest

from app.core.config import H3_RESOLUTION
from app.db.base import Base
from app.db.models import User, ZoneCellModel, now_utc
from app.db.session import SessionLocal, engine
from app.services.persistent_ownership import apply_persistent_capture


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _user(db, uid):
    db.add(User(id=uid, email=f"{uid}@x.com", username=uid, display_name=uid, password_hash="h"))


def _cell(db, cell_id, owner, *, status, captured_ago_h, protected_ago_h, privacy):
    now = now_utc()
    db.add(ZoneCellModel(
        h3_cell_id=cell_id, owner_user_id=owner, status=status,
        captured_at=now - timedelta(hours=captured_ago_h),
        protected_until=now - timedelta(hours=protected_ago_h),
        base_value=1.0, current_multiplier=1.0, lifetime_owner_count=1,
        privacy_status=privacy,
    ))


def test_privacy_zone_cannot_hide_another_users_cell():
    # IDOR guard: an attacker drawing a privacy zone over a rival's protected
    # cell and running through it must NOT flip the rival's cell to private.
    cell_id = h3.latlng_to_cell(52.50, 13.40, H3_RESOLUTION)
    with SessionLocal() as db:
        _user(db, "victim")
        _user(db, "attacker")
        # protected (fresh) cell owned by victim
        _cell(db, cell_id, "victim", status="protected", captured_ago_h=1, protected_ago_h=-11, privacy=None)
        db.commit()
        apply_persistent_capture(db, {cell_id}, {cell_id}, "attacker", "act-idor", 100.0)
        db.commit()
        c = db.get(ZoneCellModel, cell_id)
        assert c.owner_user_id == "victim"
        assert c.privacy_status is None  # attacker's zone did not hide it


def test_takeover_clears_previous_owners_privacy_flag():
    # A new owner must not inherit the previous owner's "private" flag.
    cell_id = h3.latlng_to_cell(52.60, 13.50, H3_RESOLUTION)
    with SessionLocal() as db:
        _user(db, "old")
        _user(db, "new")
        # vulnerable (decayed protection) cell owned by old, marked private
        _cell(db, cell_id, "old", status="vulnerable", captured_ago_h=25, protected_ago_h=13, privacy="private")
        db.commit()
        apply_persistent_capture(db, {cell_id}, set(), "new", "act-takeover", 100.0)
        db.commit()
        c = db.get(ZoneCellModel, cell_id)
        assert c.owner_user_id == "new"
        assert c.privacy_status is None


def test_own_cell_inside_own_zone_is_marked_private():
    # Sanity: the owner re-running through their OWN privacy zone still marks
    # their own cell private (the fix only blocks cross-user mutation).
    cell_id = h3.latlng_to_cell(52.70, 13.60, H3_RESOLUTION)
    with SessionLocal() as db:
        _user(db, "me")
        _cell(db, cell_id, "me", status="protected", captured_ago_h=1, protected_ago_h=-11, privacy=None)
        db.commit()
        apply_persistent_capture(db, {cell_id}, {cell_id}, "me", "act-own", 100.0)
        db.commit()
        c = db.get(ZoneCellModel, cell_id)
        assert c.owner_user_id == "me"
        assert c.privacy_status == "private"
