from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone

import h3
import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import Activity, GpsPointModel, PrivacyZoneModel, User, ZoneCellModel, now_utc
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


# A small bbox around (52.50, 13.40) used across the map tests.
BBOX = "13.39,52.49,13.41,52.51"


def test_private_cell_event_logs_real_owner_not_fake_transfer():
    """[wave2-#8 / G] A run through a privacy-zoned cell that is ALREADY owned by
    the runner must log the real previous owner, not a fabricated
    previous=None / new=runner 'captured from nobody' transfer."""
    from app.db.models import CaptureEventModel
    from app.services.persistent_ownership import apply_persistent_capture

    owner_id, _ = _auth("owner@example.com", "owner")
    cellid = h3.latlng_to_cell(52.50, 13.40, 10)
    with SessionLocal() as db:
        # 1. Owner captures the cell (now owned by them).
        apply_persistent_capture(db, {cellid}, set(), owner_id, "act-cap", 80.0)
        db.commit()
        # 2. Owner runs through it again with the cell inside their privacy zone.
        apply_persistent_capture(db, {cellid}, {cellid}, owner_id, "act-priv", 80.0)
        db.commit()
        ev = db.query(CaptureEventModel).filter(
            CaptureEventModel.activity_id == "act-priv", CaptureEventModel.capture_type == "private"
        ).first()
        assert ev is not None
        assert ev.previous_owner_id == owner_id   # real owner — not a fabricated None
        assert ev.new_owner_id == owner_id         # no fake transfer


def test_private_cell_event_does_not_fake_capture_of_rival_cell():
    """[wave2-#8 / G + #13] Drawing a privacy zone over a RIVAL's cell must not
    log a fake capture of it (and must not touch ownership — the IDOR guard)."""
    from app.db.models import CaptureEventModel
    from app.services.persistent_ownership import apply_persistent_capture

    alice_id, _ = _auth("a@example.com", "alice")
    bob_id, _ = _auth("b@example.com", "bob")
    cellid = h3.latlng_to_cell(52.50, 13.40, 10)
    with SessionLocal() as db:
        apply_persistent_capture(db, {cellid}, set(), bob_id, "act-bob", 80.0)  # bob owns it
        db.commit()
        # Alice runs through with the cell in HER privacy zone.
        apply_persistent_capture(db, {cellid}, {cellid}, alice_id, "act-alice", 80.0)
        db.commit()
        ev = db.query(CaptureEventModel).filter(
            CaptureEventModel.activity_id == "act-alice", CaptureEventModel.capture_type == "private"
        ).first()
        assert ev.previous_owner_id == bob_id   # bob is still the owner
        assert ev.new_owner_id == bob_id         # NOT alice — no fabricated capture
        assert db.get(ZoneCellModel, cellid).owner_user_id == bob_id  # ownership untouched (IDOR guard)
CELL_LAT, CELL_LNG = 52.50, 13.40


def test_map_cells_requires_auth():
    res = client.get(f"/map/cells?bbox={BBOX}")
    assert res.status_code == 401


def test_map_cells_works_with_auth():
    _, h = _auth("a@example.com", "alice")
    res = client.get(f"/map/cells?bbox={BBOX}", headers=h)
    assert res.status_code == 200
    assert "cells" in res.json()


def test_map_cells_bbox_filters_in_sql_via_latlng():
    """[wave4-#3] cells_in_bbox filters on the indexed lat/lng (auto-derived from
    h3) instead of loading every cell: a cell outside the bbox is excluded, one
    inside is returned, and the cached centre matches the h3 cell."""
    owner_id, h = _auth("a@example.com", "alice")
    inside = _seed_cell(owner_id, lat=CELL_LAT, lng=CELL_LNG)   # 52.50, 13.40 — inside BBOX
    outside = _seed_cell(owner_id, lat=53.55, lng=9.99)          # Hamburg — far outside

    with SessionLocal() as db:
        cell = db.get(ZoneCellModel, inside)
        assert cell.lat is not None and cell.lng is not None  # auto-populated on insert
        assert abs(cell.lat - CELL_LAT) < 0.01 and abs(cell.lng - CELL_LNG) < 0.01

    ids = {c["h3_cell_id"] for c in client.get(f"/map/cells?bbox={BBOX}", headers=h).json()["cells"]}
    assert inside in ids
    assert outside not in ids


def _seed_cell(owner_id: str, lat: float = CELL_LAT, lng: float = CELL_LNG) -> str:
    h3id = h3.latlng_to_cell(lat, lng, 10)
    with SessionLocal() as db:
        db.add(ZoneCellModel(
            h3_cell_id=h3id, owner_user_id=owner_id, status="vulnerable",
            captured_at=now_utc() - timedelta(hours=24),
            protected_until=now_utc() - timedelta(hours=12),
            base_value=1.0, current_multiplier=1.0, lifetime_owner_count=1,
        ))
        db.commit()
    return h3id


def _set_privacy_defaults(headers: dict, *, hide_start_end=False, public_route=False, anonymized=False) -> None:
    client.patch("/auth/me", headers=headers, json={"privacy_defaults": {
        "hideStartEnd": hide_start_end, "publicRoute": public_route,
        "territoryPublicAnonymized": anonymized,
    }})


def _set_team(owner_id: str, color: str = "orange") -> None:
    with SessionLocal() as db:
        db.get(User, owner_id).team_color = color
        db.commit()


def _find_cell(cells: list[dict], h3id: str) -> dict:
    return next(c for c in cells if c["h3_cell_id"] == h3id)


def test_anonymized_owner_cell_is_deprofiled_for_strangers():
    owner_id, owner_h = _auth("owner@example.com", "owner")
    _, viewer_h = _auth("viewer@example.com", "viewer")
    _set_team(owner_id, "orange")
    _set_privacy_defaults(owner_h, anonymized=True)
    h3id = _seed_cell(owner_id)
    cells = client.get(f"/map/cells?bbox={BBOX}", headers=viewer_h).json()["cells"]
    cell = _find_cell(cells, h3id)
    assert cell["owner_user_id"] is None
    assert cell["owner_team_color"] is None
    assert cell["owner_region_code"] is None
    assert cell["captured_at"] is None
    assert cell["protected_until"] is None
    assert cell["display_owner_label"] == "Other runner"


def test_anonymized_owner_still_sees_own_cell_fully():
    owner_id, owner_h = _auth("owner@example.com", "owner")
    _set_team(owner_id, "orange")
    _set_privacy_defaults(owner_h, anonymized=True)
    h3id = _seed_cell(owner_id)
    cells = client.get(f"/map/cells?bbox={BBOX}", headers=owner_h).json()["cells"]
    cell = _find_cell(cells, h3id)
    assert cell["owner_is_current_user"] is True
    assert cell["owner_user_id"] == owner_id
    assert cell["captured_at"] is not None


def test_non_anonymized_owner_cell_unchanged_for_strangers():
    owner_id, owner_h = _auth("owner@example.com", "owner")
    _, viewer_h = _auth("viewer@example.com", "viewer")
    _set_team(owner_id, "teal")
    _set_privacy_defaults(owner_h, anonymized=False)
    h3id = _seed_cell(owner_id)
    cells = client.get(f"/map/cells?bbox={BBOX}", headers=viewer_h).json()["cells"]
    cell = _find_cell(cells, h3id)
    assert cell["owner_user_id"] == owner_id
    assert cell["owner_team_color"] == "teal"
    assert cell["captured_at"] is not None


from types import SimpleNamespace


def _line(n: int, start_lat: float = 52.50, step: float = 0.001) -> list:
    # n points heading north, ~111 m apart per 0.001 deg lat. Each has .lat/.lng.
    return [SimpleNamespace(lat=start_lat + i * step, lng=13.40) for i in range(n)]


def test_trim_polyline_ends_drops_both_ends():
    from app.services.route_privacy import trim_polyline_ends
    pts = _line(30)  # ~3.2 km total
    trimmed = trim_polyline_ends(pts, meters=500.0)
    assert len(trimmed) < len(pts)
    assert trimmed[0].lat > pts[0].lat
    assert trimmed[-1].lat < pts[-1].lat


def test_trim_polyline_ends_short_route_returns_safe_midpoint():
    from app.services.route_privacy import trim_polyline_ends
    pts = _line(3)  # ~220 m — too short to trim 500 m off both ends
    trimmed = trim_polyline_ends(pts, meters=500.0)
    assert len(trimmed) == 1
    assert trimmed[0] is pts[len(pts) // 2]


def test_trim_polyline_ends_empty_is_safe():
    from app.services.route_privacy import trim_polyline_ends
    assert trim_polyline_ends([], meters=500.0) == []


def test_trim_polyline_ends_tiny_inputs_documented():
    # 1- and 2-point inputs can't be meaningfully trimmed (no interior). The
    # analyze pipeline requires >= 4 GPS points, so a real shared route never
    # hits this; we pin the behavior to guard against regression: collapse to
    # a single point rather than returning both raw ends.
    from app.services.route_privacy import trim_polyline_ends
    one = [SimpleNamespace(lat=52.50, lng=13.40)]
    two = [SimpleNamespace(lat=52.50, lng=13.40), SimpleNamespace(lat=52.51, lng=13.40)]
    assert trim_polyline_ends(one, meters=500.0) == one  # only point that exists
    assert len(trim_polyline_ends(two, meters=500.0)) == 1  # never both ends


def _seed_activity_with_line(owner_id: str, n: int = 30) -> str:
    activity_id = f"{owner_id}:pubact"
    with SessionLocal() as db:
        db.add(Activity(
            id=activity_id, user_id=owner_id, type="run",
            started_at=now_utc() - timedelta(hours=2), ended_at=now_utc() - timedelta(hours=1),
            distance_m=3000.0, duration_seconds=1800, moving_duration_seconds=1800,
            avg_speed_kmh=6.0, max_speed_kmh=8.0, avg_pace_sec_km=360,
            pause_ratio=0.0, gps_quality_score=95.0, anti_cheat_score=90,
            claim_integrity=1.0, is_valid_for_capture=False,
            analysis_status="valid_activity_no_capture",
        ))
        base = now_utc() - timedelta(hours=2)
        for i in range(n):
            db.add(GpsPointModel(
                activity_id=activity_id, lat=52.50 + i * 0.001, lng=13.40,
                timestamp=base + timedelta(seconds=i * 10),
            ))
        db.commit()
    return "pubact"


def test_public_route_trims_when_hide_start_end_on():
    owner_id, owner_h = _auth("owner@example.com", "owner")
    _, viewer_h = _auth("viewer@example.com", "viewer")
    _set_privacy_defaults(owner_h, public_route=True, hide_start_end=True)
    _seed_activity_with_line(owner_id, n=30)
    body = client.get(f"/activities/public/{owner_id}/pubact", headers=viewer_h).json()
    pts = body["points"]
    assert len(pts) < 30
    assert pts[0]["lat"] >= 52.50 + 0.004  # start pulled >= ~450 m north of the true start


def test_public_route_full_when_hide_start_end_off():
    owner_id, owner_h = _auth("owner@example.com", "owner")
    _, viewer_h = _auth("viewer@example.com", "viewer")
    _set_privacy_defaults(owner_h, public_route=True, hide_start_end=False)
    _seed_activity_with_line(owner_id, n=30)
    body = client.get(f"/activities/public/{owner_id}/pubact", headers=viewer_h).json()
    assert len(body["points"]) == 30
    assert body["points"][0]["lat"] == 52.50


def test_public_route_uses_runner_alias_when_anonymous():
    owner_id, owner_h = _auth("owner@example.com", "owner")
    _, viewer_h = _auth("viewer@example.com", "viewer")
    _set_privacy_defaults(owner_h, public_route=True)
    client.patch("/auth/me", headers=owner_h, json={"anonymous_leaderboard": True})
    _seed_activity_with_line(owner_id, n=5)
    body = client.get(f"/activities/public/{owner_id}/pubact", headers=viewer_h).json()
    assert body["owner_username"] == f"runner-{owner_id[:8]}"


def test_creating_zone_sweeps_existing_cells_private():
    owner_id, owner_h = _auth("owner@example.com", "owner")
    _, viewer_h = _auth("viewer@example.com", "viewer")
    inside = _seed_cell(owner_id, lat=52.50, lng=13.40)
    outside = _seed_cell(owner_id, lat=52.60, lng=13.50)
    res = client.post("/privacy-zones", headers=owner_h, json={
        "center_lat": 52.50, "center_lng": 13.40, "radius_m": 300, "type": "home",
    })
    assert res.status_code == 200
    with SessionLocal() as db:
        assert db.get(ZoneCellModel, inside).privacy_status == "private"
        assert db.get(ZoneCellModel, outside).privacy_status is None
    cells = client.get(f"/map/cells?bbox={BBOX}", headers=viewer_h).json()["cells"]
    assert _find_cell(cells, inside)["status"] == "private"


def test_updating_zone_sweeps_for_new_radius():
    owner_id, owner_h = _auth("owner@example.com", "owner")
    near = _seed_cell(owner_id, lat=52.5010, lng=13.40)  # ~110 m north of centre
    zone = client.post("/privacy-zones", headers=owner_h, json={
        "center_lat": 52.50, "center_lng": 13.40, "radius_m": 50, "type": "home",
    }).json()
    with SessionLocal() as db:
        assert db.get(ZoneCellModel, near).privacy_status is None  # outside 50 m
    client.patch(f"/privacy-zones/{zone['id']}", headers=owner_h, json={
        "center_lat": 52.50, "center_lng": 13.40, "radius_m": 500, "type": "home",
    })
    with SessionLocal() as db:
        assert db.get(ZoneCellModel, near).privacy_status == "private"  # now inside 500 m


def test_zone_allowing_public_claims_does_not_sweep_existing_cells():
    # public_claims_allowed=True means the zone does NOT hide claims — the
    # analyze path already skips it, so the retroactive sweep must too.
    owner_id, owner_h = _auth("owner@example.com", "owner")
    inside = _seed_cell(owner_id, lat=52.50, lng=13.40)
    res = client.post("/privacy-zones", headers=owner_h, json={
        "center_lat": 52.50, "center_lng": 13.40, "radius_m": 300, "type": "home",
        "public_claims_allowed": True,
    })
    assert res.status_code == 200
    with SessionLocal() as db:
        # NOT swept private — the flag is honoured.
        assert db.get(ZoneCellModel, inside).privacy_status is None


def test_profile_recent_activities_include_kudo_state():
    owner_id, owner_h = _auth("ku_owner@example.com", "kuowner")
    viewer_id, viewer_h = _auth("ku_viewer@example.com", "kuviewer")
    req = client.post("/friends/request", headers=viewer_h, json={"username": "kuowner"}).json()
    client.post(f"/friends/{req['id']}/accept", headers=owner_h)
    with SessionLocal() as db:
        db.add(Activity(
            id=f"{owner_id}:ka1", user_id=owner_id, type="run",
            started_at=now_utc(), ended_at=now_utc(),
            distance_m=1000.0, duration_seconds=600, moving_duration_seconds=600,
            avg_speed_kmh=6.0, max_speed_kmh=8.0, avg_pace_sec_km=360,
            pause_ratio=0.0, gps_quality_score=95.0, anti_cheat_score=90,
            claim_integrity=1.0, is_valid_for_capture=False,
            analysis_status="valid_activity_no_capture",
        ))
        db.commit()
    prof = client.get(f"/users/{owner_id}/profile", headers=viewer_h).json()
    act = prof["recent_activities"][0]
    assert act["kudo_count"] == 0
    assert act["i_gave_kudos"] is False
    assert act["my_reaction"] is None
    client.post("/activities/ka1/kudos", headers=viewer_h, json={"reaction": "fire"})
    prof2 = client.get(f"/users/{owner_id}/profile", headers=viewer_h).json()
    act2 = prof2["recent_activities"][0]
    assert act2["kudo_count"] == 1
    assert act2["i_gave_kudos"] is True
    assert act2["my_reaction"] == "fire"


def test_profile_kudo_reaction_overwrite_is_deterministic():
    owner_id, owner_h = _auth("ov_owner@example.com", "ovowner")
    viewer_id, viewer_h = _auth("ov_viewer@example.com", "ovviewer")
    req = client.post("/friends/request", headers=viewer_h, json={"username": "ovowner"}).json()
    client.post(f"/friends/{req['id']}/accept", headers=owner_h)
    with SessionLocal() as db:
        db.add(Activity(
            id=f"{owner_id}:ka2", user_id=owner_id, type="run",
            started_at=now_utc(), ended_at=now_utc(),
            distance_m=1000.0, duration_seconds=600, moving_duration_seconds=600,
            avg_speed_kmh=6.0, max_speed_kmh=8.0, avg_pace_sec_km=360,
            pause_ratio=0.0, gps_quality_score=95.0, anti_cheat_score=90,
            claim_integrity=1.0, is_valid_for_capture=False,
            analysis_status="valid_activity_no_capture",
        ))
        db.commit()
    client.post("/activities/ka2/kudos", headers=viewer_h, json={"reaction": "clap"})
    client.post("/activities/ka2/kudos", headers=viewer_h, json={"reaction": "fire"})
    act = client.get(f"/users/{owner_id}/profile", headers=viewer_h).json()["recent_activities"][0]
    assert act["kudo_count"] == 1
    assert act["my_reaction"] == "fire"
    with SessionLocal() as db:
        from app.db.models import Kudo
        assert db.query(Kudo).filter(Kudo.activity_id == f"{owner_id}:ka2").count() == 1


def test_profile_zero_activities_no_crash():
    owner_id, owner_h = _auth("z_owner@example.com", "zowner")
    _, viewer_h = _auth("z_viewer@example.com", "zviewer")
    req = client.post("/friends/request", headers=viewer_h, json={"username": "zowner"}).json()
    client.post(f"/friends/{req['id']}/accept", headers=owner_h)
    prof = client.get(f"/users/{owner_id}/profile", headers=viewer_h).json()
    assert prof["recent_activities"] == []
