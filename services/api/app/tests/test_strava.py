from __future__ import annotations

import os

import pytest
from fastapi.testclient import TestClient

from app.db.base import Base
from app.db.models import StravaLink
from app.db.session import SessionLocal, engine
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    os.environ["ALLOW_DEV_USER_FALLBACK"] = "false"
    os.environ["STRAVA_VERIFY_MODE"] = "stub"
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    os.environ.pop("STRAVA_VERIFY_MODE", None)


def _auth(email: str = "alice@example.com", username: str = "alice") -> dict:
    body = client.post(
        "/auth/register",
        json={"email": email, "username": username, "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


def test_auth_url_in_stub_mode_returns_stub_url():
    h = _auth()
    response = client.get("/strava/auth-url", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert body["mode"] == "stub"
    assert body["url"].startswith("stub://strava-auth?state=")


def test_status_initially_not_linked():
    h = _auth()
    body = client.get("/strava/status", headers=h).json()
    assert body["linked"] is False


def test_connect_with_stub_code_creates_link():
    h = _auth()
    response = client.post("/strava/connect", json={"code": "stub:athlete-1"}, headers=h)
    assert response.status_code == 200
    body = response.json()
    assert body["linked"] is True
    assert body["athlete_id"] == "athlete-1"
    assert body["auto_push"] is True

    status = client.get("/strava/status", headers=h).json()
    assert status["linked"] is True
    assert status["athlete_id"] == "athlete-1"


def test_connect_rejects_malformed_code():
    h = _auth()
    response = client.post("/strava/connect", json={"code": "no-stub-prefix"}, headers=h)
    assert response.status_code == 401


def test_connect_twice_updates_existing_link():
    h = _auth()
    client.post("/strava/connect", json={"code": "stub:athlete-A"}, headers=h)
    response = client.post("/strava/connect", json={"code": "stub:athlete-A"}, headers=h)
    assert response.status_code == 200
    with SessionLocal() as db:
        assert db.query(StravaLink).count() == 1


def test_connect_refuses_to_steal_athlete_id():
    h_a = _auth("a@example.com", "alice")
    h_b = _auth("b@example.com", "bob")
    client.post("/strava/connect", json={"code": "stub:athlete-shared"}, headers=h_a)
    response = client.post("/strava/connect", json={"code": "stub:athlete-shared"}, headers=h_b)
    assert response.status_code == 409


def test_disconnect_removes_link():
    h = _auth()
    client.post("/strava/connect", json={"code": "stub:athlete-X"}, headers=h)
    response = client.delete("/strava/disconnect", headers=h)
    assert response.status_code == 200
    assert response.json()["removed"] is True

    after = client.get("/strava/status", headers=h).json()
    assert after["linked"] is False


def test_disconnect_when_not_linked_returns_removed_false():
    h = _auth()
    response = client.delete("/strava/disconnect", headers=h)
    assert response.status_code == 200
    assert response.json()["removed"] is False


def test_auto_push_toggle():
    h = _auth()
    client.post("/strava/connect", json={"code": "stub:athlete-T"}, headers=h)
    response = client.patch("/strava/auto-push", json={"enabled": False}, headers=h)
    assert response.status_code == 200
    assert response.json()["auto_push"] is False

    status = client.get("/strava/status", headers=h).json()
    assert status["auto_push"] is False


def test_auto_push_when_not_linked_404():
    h = _auth()
    response = client.patch("/strava/auto-push", json={"enabled": True}, headers=h)
    assert response.status_code == 404


def test_push_specific_activity_returns_stub_id():
    h = _auth()
    client.post("/strava/connect", json={"code": "stub:athlete-P"}, headers=h)
    # Create a minimal valid activity through the analysis endpoint.
    activity_payload = _minimal_activity_payload()
    analyze = client.post("/activities/analyze", json=activity_payload, headers=h)
    assert analyze.status_code == 200

    response = client.post(f"/strava/push/{activity_payload['id']}", headers=h)
    assert response.status_code == 200
    body = response.json()
    assert body["strava_activity_id"].startswith("stub-")


def test_push_is_idempotent_does_not_duplicate(monkeypatch):
    """[#16] A second push of an already-pushed activity must NOT create a
    duplicate on the athlete's Strava feed. It returns the existing id and does
    not invoke the underlying upload again."""
    from unittest import mock

    h = _auth()
    client.post("/strava/connect", json={"code": "stub:athlete-IDEM"}, headers=h)
    activity_payload = _minimal_activity_payload()
    client.post("/activities/analyze", json=activity_payload, headers=h)

    first = client.post(f"/strava/push/{activity_payload['id']}", headers=h)
    assert first.status_code == 200
    first_id = first.json()["strava_activity_id"]
    assert first_id.startswith("stub-")

    # Spy on the real upload — it must NOT be called on the second push.
    import app.services.strava as strava_service

    with mock.patch.object(strava_service, "_push_to_strava") as upload_spy:
        second = client.post(f"/strava/push/{activity_payload['id']}", headers=h)
        assert second.status_code == 200
        assert second.json()["strava_activity_id"] == first_id  # same id, not a new one
        upload_spy.assert_not_called()

    # And the persisted id is unchanged (the original reference was not lost).
    # Fresh DB → exactly one activity row; query it directly to avoid depending
    # on whether the stored id is namespaced.
    with SessionLocal() as db:
        from app.db.models import Activity

        rows = db.query(Activity).all()
        assert len(rows) == 1
        assert rows[0].strava_activity_id == first_id


def test_push_unknown_activity_404():
    h = _auth()
    client.post("/strava/connect", json={"code": "stub:athlete-Q"}, headers=h)
    response = client.post("/strava/push/does-not-exist", headers=h)
    assert response.status_code == 404


def test_push_without_link_404():
    h = _auth()
    activity_payload = _minimal_activity_payload()
    analyze = client.post("/activities/analyze", json=activity_payload, headers=h)
    assert analyze.status_code == 200
    response = client.post(f"/strava/push/{activity_payload['id']}", headers=h)
    assert response.status_code == 404


def test_prod_mode_auth_url_without_client_id_returns_501():
    h = _auth()
    os.environ["STRAVA_VERIFY_MODE"] = "prod"
    os.environ.pop("STRAVA_CLIENT_ID", None)
    os.environ.pop("STRAVA_REDIRECT_URI", None)
    try:
        response = client.get("/strava/auth-url", headers=h)
        assert response.status_code == 501
    finally:
        os.environ["STRAVA_VERIFY_MODE"] = "stub"


def test_tokens_are_encrypted_at_rest():
    from app.services.token_crypto import decrypt_token

    h = _auth()
    client.post("/strava/connect", json={"code": "stub:athlete-enc"}, headers=h)
    with SessionLocal() as db:
        link = db.query(StravaLink).filter(StravaLink.athlete_id == "athlete-enc").first()
        assert link is not None
        # Stored value is ciphertext, not the stub plaintext...
        assert link.access_token != "stub-access-athlete-enc"
        assert link.refresh_token != "stub-refresh-athlete-enc"
        # ...but decrypts back to the original.
        assert decrypt_token(link.access_token) == "stub-access-athlete-enc"
        assert decrypt_token(link.refresh_token) == "stub-refresh-athlete-enc"


def _minimal_activity_payload() -> dict:
    """A minimal activity payload accepted by /activities/analyze. GPS points
    are spread enough apart to register positive distance so the backend
    actually saves the row."""
    import uuid

    return {
        "id": str(uuid.uuid4()),
        "type": "run",
        "started_at": "2026-05-25T12:00:00Z",
        "ended_at": "2026-05-25T12:10:00Z",
        "duration_seconds": 600,
        "distance_m": 800.0,
        "avg_speed_kmh": 8.0,
        "max_speed_kmh": 10.0,
        "avg_pace_sec_km": 450,
        "pause_ratio": 0.0,
        "gps_quality_estimate": 95,
        "points": [
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-25T12:00:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 0, "provider": "fused"},
            {"lat": 52.5210, "lng": 13.4060, "timestamp": "2026-05-25T12:02:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 45, "provider": "fused"},
            {"lat": 52.5215, "lng": 13.4055, "timestamp": "2026-05-25T12:05:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 90, "provider": "fused"},
            {"lat": 52.5205, "lng": 13.4045, "timestamp": "2026-05-25T12:07:30Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 180, "provider": "fused"},
            {"lat": 52.5200, "lng": 13.4050, "timestamp": "2026-05-25T12:10:00Z", "accuracy_m": 5, "altitude_m": 50, "speed_mps": 2.5, "heading": 270, "provider": "fused"},
        ],
    }
