from __future__ import annotations

import os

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


def _auth() -> dict:
    body = client.post(
        "/auth/register",
        json={"email": "alice@example.com", "username": "alice", "password": "password123", "age_confirmed": True},
    ).json()
    return {"Authorization": f"Bearer {body['access_token']}"}


GPX_SAMPLE = """<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Strava" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>Imported run</name><trkseg>
    <trkpt lat="52.5200000" lon="13.4050000"><ele>50.0</ele><time>2026-05-26T08:00:00Z</time></trkpt>
    <trkpt lat="52.5245000" lon="13.4050000"><ele>50.0</ele><time>2026-05-26T08:02:30Z</time></trkpt>
    <trkpt lat="52.5245000" lon="13.4115000"><ele>50.0</ele><time>2026-05-26T08:05:00Z</time></trkpt>
    <trkpt lat="52.5200000" lon="13.4115000"><ele>50.0</ele><time>2026-05-26T08:07:30Z</time></trkpt>
    <trkpt lat="52.5200000" lon="13.4050000"><ele>50.0</ele><time>2026-05-26T08:10:00Z</time></trkpt>
  </trkseg></trk>
</gpx>"""


TCX_SAMPLE = """<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities><Activity Sport="Running">
    <Id>2026-05-26T08:00:00Z</Id>
    <Lap StartTime="2026-05-26T08:00:00Z"><Track>
      <Trackpoint><Time>2026-05-26T08:00:00Z</Time><Position><LatitudeDegrees>52.5200</LatitudeDegrees><LongitudeDegrees>13.4050</LongitudeDegrees></Position></Trackpoint>
      <Trackpoint><Time>2026-05-26T08:05:00Z</Time><Position><LatitudeDegrees>52.5245</LatitudeDegrees><LongitudeDegrees>13.4115</LongitudeDegrees></Position></Trackpoint>
      <Trackpoint><Time>2026-05-26T08:10:00Z</Time><Position><LatitudeDegrees>52.5200</LatitudeDegrees><LongitudeDegrees>13.4050</LongitudeDegrees></Position></Trackpoint>
    </Track></Lap>
  </Activity></Activities>
</TrainingCenterDatabase>"""


def test_import_gpx_creates_activity():
    h = _auth()
    response = client.post("/activities/import", json={"content": GPX_SAMPLE}, headers=h)
    assert response.status_code == 200
    body = response.json()
    assert body["imported"] is True
    assert body["point_count"] == 5
    # Activity should now be queryable.
    list_response = client.get("/activities", headers=h).json()
    assert len(list_response["items"]) == 1


def test_import_tcx_creates_activity():
    h = _auth()
    response = client.post("/activities/import", json={"content": TCX_SAMPLE}, headers=h)
    assert response.status_code == 200
    body = response.json()
    assert body["imported"] is True
    assert body["point_count"] == 3


def test_import_rejects_empty():
    h = _auth()
    response = client.post("/activities/import", json={"content": " "}, headers=h)
    assert response.status_code == 422  # Pydantic min_length=20


def test_import_rejects_garbage_xml():
    h = _auth()
    response = client.post(
        "/activities/import",
        json={"content": "<not><real>xml</but-no-close>"},
        headers=h,
    )
    assert response.status_code == 400


def test_import_rejects_xml_without_track():
    h = _auth()
    response = client.post(
        "/activities/import",
        json={"content": "<?xml version='1.0'?><gpx xmlns='http://www.topografix.com/GPX/1/1'><metadata/></gpx>"},
        headers=h,
    )
    assert response.status_code == 400


def test_import_skips_points_with_malformed_coordinates():
    # A corrupt lat/lon must not 500 the importer — the bad point is skipped
    # and the rest import cleanly.
    h = _auth()
    gpx = (
        "<?xml version='1.0'?>"
        "<gpx version='1.1' xmlns='http://www.topografix.com/GPX/1/1'><trk><trkseg>"
        "<trkpt lat='abc' lon='13.4050'><time>2026-05-26T08:00:00Z</time></trkpt>"
        "<trkpt lat='52.5200' lon='13.4050'><time>2026-05-26T08:02:30Z</time></trkpt>"
        "<trkpt lat='52.5245' lon='13.4115'><time>2026-05-26T08:05:00Z</time></trkpt>"
        "<trkpt lat='52.5200' lon='13.4115'><time>2026-05-26T08:07:30Z</time></trkpt>"
        "</trkseg></trk></gpx>"
    )
    response = client.post("/activities/import", json={"content": gpx}, headers=h)
    assert response.status_code == 200
    assert response.json()["point_count"] == 3  # the malformed point was dropped


def test_import_all_malformed_coordinates_returns_400_not_500():
    h = _auth()
    gpx = (
        "<?xml version='1.0'?>"
        "<gpx version='1.1' xmlns='http://www.topografix.com/GPX/1/1'><trk><trkseg>"
        "<trkpt lat='abc' lon='xyz'><time>2026-05-26T08:00:00Z</time></trkpt>"
        "<trkpt lat='nope' lon='nan!!'><time>2026-05-26T08:02:30Z</time></trkpt>"
        "</trkseg></trk></gpx>"
    )
    response = client.post("/activities/import", json={"content": gpx}, headers=h)
    assert response.status_code == 400  # clean no_track_points, not an unhandled 500


def test_import_requires_auth():
    response = client.post("/activities/import", json={"content": GPX_SAMPLE})
    assert response.status_code == 401
