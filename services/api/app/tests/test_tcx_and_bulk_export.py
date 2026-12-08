from __future__ import annotations

import io
import os
import uuid
import zipfile

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.session import engine
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


def _auth(email: str = "alice@example.com", username: str = "alice") -> dict:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


def _payload() -> tuple[str, dict]:
    activity_id = str(uuid.uuid4())
    return activity_id, {
        "id": activity_id,
        "type": "run",
        "started_at": "2026-05-26T10:00:00Z",
        "ended_at": "2026-05-26T10:10:00Z",
        "duration_seconds": 600,
        "distance_m": 800.0,
        "avg_speed_kmh": 8.0,
        "max_speed_kmh": 10.0,
        "avg_pace_sec_km": 450,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T10:00:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4050, "timestamp": "2026-05-26T10:02:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5245, "lng": 13.4115, "timestamp": "2026-05-26T10:05:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 90, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4115, "timestamp": "2026-05-26T10:07:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 180, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-26T10:10:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 270, "provider": "fused"},
        ],
    }


def test_tcx_export_well_formed():
    h = _auth()
    activity_id, payload = _payload()
    client.post("/activities/analyze", json=payload, headers=h)
    response = client.get(f"/activities/{activity_id}/tcx", headers=h)
    assert response.status_code == 200
    assert "tcx" in response.headers["content-type"]
    body = response.text
    assert body.startswith("<?xml")
    assert "<TrainingCenterDatabase" in body
    assert "Sport=\"Running\"" in body
    # 5 points -> 5 Trackpoints
    assert body.count("<Trackpoint>") == 5
    assert "<DistanceMeters>" in body  # cumulative distance written


def test_tcx_export_other_user_404():
    h_a = _auth()
    h_b = _auth("b@example.com", "bob")
    activity_id, payload = _payload()
    client.post("/activities/analyze", json=payload, headers=h_a)
    response = client.get(f"/activities/{activity_id}/tcx", headers=h_b)
    assert response.status_code == 404


def test_bulk_export_gpx_zip():
    h = _auth()
    for _ in range(3):
        _, payload = _payload()
        payload["id"] = str(uuid.uuid4())
        client.post("/activities/analyze", json=payload, headers=h)
    response = client.get("/activities/export-bulk?fmt=gpx", headers=h)
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/zip"
    archive = zipfile.ZipFile(io.BytesIO(response.content))
    names = archive.namelist()
    assert len(names) == 3
    assert all(n.endswith(".gpx") for n in names)
    # First file is well-formed GPX.
    first = archive.read(names[0]).decode("utf-8")
    assert "<gpx version=\"1.1\"" in first


def test_bulk_export_tcx_zip():
    h = _auth()
    _, payload = _payload()
    client.post("/activities/analyze", json=payload, headers=h)
    response = client.get("/activities/export-bulk?fmt=tcx", headers=h)
    assert response.status_code == 200
    archive = zipfile.ZipFile(io.BytesIO(response.content))
    names = archive.namelist()
    assert len(names) == 1
    assert names[0].endswith(".tcx")


def test_bulk_export_rejects_unknown_format():
    h = _auth()
    response = client.get("/activities/export-bulk?fmt=xml", headers=h)
    assert response.status_code == 422


def test_bulk_export_only_owner_activities():
    h_a = _auth()
    h_b = _auth("b@example.com", "bob")
    for _ in range(2):
        _, payload = _payload()
        payload["id"] = str(uuid.uuid4())
        client.post("/activities/analyze", json=payload, headers=h_a)
    _, payload = _payload()
    payload["id"] = str(uuid.uuid4())
    client.post("/activities/analyze", json=payload, headers=h_b)
    response = client.get("/activities/export-bulk?fmt=gpx", headers=h_b)
    archive = zipfile.ZipFile(io.BytesIO(response.content))
    assert len(archive.namelist()) == 1
