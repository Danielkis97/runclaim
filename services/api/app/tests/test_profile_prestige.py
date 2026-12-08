from __future__ import annotations

import os
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import RegionAward, SeasonAward, SeasonModel, User
from app.db.session import SessionLocal, engine
from app.main import app

_client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _register_user(email, username):
    body = _client.post("/auth/register",
                        json={"email": email, "username": username, "password": "password123", "age_confirmed": True}).json()
    return body["user"]["id"], {"Authorization": f"Bearer {body['access_token']}"}


def _mk_season(db, year, month):
    start = datetime(year, month, 1, tzinfo=timezone.utc)
    end = datetime(year + (month == 12), 1 if month == 12 else month + 1, 1, tzinfo=timezone.utc)
    s = SeasonModel(name=f"Month {year}-{month:02d}", type="monthly", starts_at=start, ends_at=end, status="settled")
    db.add(s); db.flush()
    return s


def _season_award(db, uid, season, board, rank, tier):
    db.add(SeasonAward(user_id=uid, season_id=season.id, season_name=season.name,
                       leaderboard_type=board, rank=rank, tier=tier, points_snapshot=10))


def _region_award(db, uid, period_label, region_code, region_name):
    db.add(RegionAward(user_id=uid, period_label=period_label,
                       period_start=datetime(int(period_label[:4]), int(period_label[5:]), 1, tzinfo=timezone.utc),
                       region_code=region_code, region_name=region_name, rank=1, tier="champion",
                       score_snapshot=2.0, members_count=3))


def _seed_target(db, uid="target", public=True, anon=False):
    db.add(User(id=uid, username=uid, public_profile=public, anonymous_leaderboard=anon))
    db.flush()


def test_visible_profile_has_prestige_block():
    _, h = _register_user("viewer@x.com", "viewer")
    with SessionLocal() as db:
        _seed_target(db, public=True)
        s = _mk_season(db, 2026, 5)
        _season_award(db, "target", s, "overall", 1, "champion")   # unlocks first_title + monthly_champion
        _region_award(db, "target", "2026-05", "DE-BY", "Bayern")
        db.commit()
    body = _client.get("/users/target/profile", headers=h).json()
    keys = {a["key"] for a in body["prestige"]["achievements"]}
    assert {"first_title", "monthly_champion"} <= keys
    assert all(set(a) == {"key", "title", "tier"} for a in body["prestige"]["achievements"])  # no progress
    assert body["prestige"]["season_award_count"] == 1
    assert body["prestige"]["region_titles"]["count"] == 1
    assert body["prestige"]["region_titles"]["recent"][0] == {"period_label": "2026-05", "region_name": "Bayern"}


def test_not_visible_profile_404_no_prestige():
    _, h = _register_user("viewer2@x.com", "viewer2")
    with SessionLocal() as db:
        _seed_target(db, "hidden", public=False)
        s = _mk_season(db, 2026, 5); _season_award(db, "hidden", s, "overall", 1, "champion")
        db.commit()
    assert _client.get("/users/hidden/profile", headers=h).status_code == 404


def test_anonymous_target_masked_but_prestige_shown():
    _, h = _register_user("viewer3@x.com", "viewer3")
    with SessionLocal() as db:
        _seed_target(db, "anon", public=True, anon=True)
        s = _mk_season(db, 2026, 5); _season_award(db, "anon", s, "overall", 1, "champion")
        db.commit()
    body = _client.get("/users/anon/profile", headers=h).json()
    assert body["username"].startswith("runner-")                 # masked
    assert "monthly_champion" in {a["key"] for a in body["prestige"]["achievements"]}
    assert body["recent_activities"] == []                        # no extra PII to a stranger


def test_no_awards_empty_block():
    _, h = _register_user("viewer4@x.com", "viewer4")
    with SessionLocal() as db:
        _seed_target(db, "bare", public=True)
        db.commit()
    p = _client.get("/users/bare/profile", headers=h).json()["prestige"]
    assert p == {"achievements": [], "season_award_count": 0, "region_titles": {"count": 0, "recent": []}}


def test_triple_crown_on_profile():
    _, h = _register_user("viewer5@x.com", "viewer5")
    with SessionLocal() as db:
        _seed_target(db, "tc", public=True)
        s = _mk_season(db, 2026, 5)
        for board in ("overall", "walking", "running"):
            _season_award(db, "tc", s, board, 1, "champion")
        db.commit()
    p = _client.get("/users/tc/profile", headers=h).json()["prestige"]
    assert "triple_crown" in {a["key"] for a in p["achievements"]}
    assert p["season_award_count"] == 3


def test_region_recent_cap_and_only_prestige():
    _, h = _register_user("viewer6@x.com", "viewer6")
    with SessionLocal() as db:
        _seed_target(db, "rc", public=True)
        for mo in (1, 2, 3, 4, 5):
            _region_award(db, "rc", f"2026-{mo:02d}", "DE-BY", "Bayern")
        db.commit()
    p = _client.get("/users/rc/profile", headers=h).json()["prestige"]
    assert p["region_titles"]["count"] == 5 and len(p["region_titles"]["recent"]) == 3
    assert p["region_titles"]["recent"][0]["period_label"] == "2026-05"   # newest first
    # only prestige-category badges appear (derive the allowed keys from CATALOG so this
    # stays correct as new prestige achievements are added, e.g. the bundesland_* badges).
    from app.services.achievements import CATALOG
    prestige_keys = {a.key for a in CATALOG if a.category == "prestige"}
    assert all(a["key"] in prestige_keys for a in p["achievements"])
