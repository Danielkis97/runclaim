"""TCX (Garmin Training Center Database) export.

TCX carries richer workout structure than GPX: lap totals (distance,
duration, calories, avg/max speed) plus per-trackpoint distance and
speed. We emit one Activity > Lap > Track since RunClaim doesn't yet
split into multiple laps server-side.

Schema: http://www8.garmin.com/xmlschemas/TrainingCenterDatabasev2.xsd
"""

from __future__ import annotations

from datetime import datetime, timezone
from xml.sax.saxutils import escape

from app.db.models import Activity, GpsPointModel


TCX_HEADER = """<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase
    xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"
    xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
"""


# TCX <Activity Sport=...> only accepts a fixed enum. Map our internal
# activity types to the closest schema-valid value.
def _tcx_sport(activity_type: str | None) -> str:
    if activity_type in {"run", "intervals", "tempo", "easy"}:
        return "Running"
    if activity_type in {"bike", "cycle"}:
        return "Biking"
    return "Other"


def activity_to_tcx(activity: Activity, points: list[GpsPointModel]) -> str:
    sport = _tcx_sport(activity.type)
    start_iso = _isoformat(activity.started_at)
    parts: list[str] = [TCX_HEADER]
    parts.append("  <Activities>\n")
    parts.append(f"    <Activity Sport=\"{escape(sport)}\">\n")
    parts.append(f"      <Id>{escape(start_iso)}</Id>\n")
    parts.append(f"      <Lap StartTime=\"{escape(start_iso)}\">\n")
    parts.append(f"        <TotalTimeSeconds>{activity.duration_seconds or 0}</TotalTimeSeconds>\n")
    parts.append(f"        <DistanceMeters>{activity.distance_m or 0:.1f}</DistanceMeters>\n")
    if activity.max_speed_kmh:
        parts.append(f"        <MaximumSpeed>{activity.max_speed_kmh / 3.6:.3f}</MaximumSpeed>\n")
    parts.append("        <Calories>0</Calories>\n")
    parts.append("        <Intensity>Active</Intensity>\n")
    parts.append("        <TriggerMethod>Manual</TriggerMethod>\n")
    parts.append("        <Track>\n")

    cumulative_m = 0.0
    prev_lat = prev_lng = None
    for point in points:
        if prev_lat is not None and prev_lng is not None:
            cumulative_m += _haversine_m(prev_lat, prev_lng, point.lat, point.lng)
        prev_lat, prev_lng = point.lat, point.lng
        time_iso = _isoformat(point.timestamp)
        elevation = "" if point.altitude_m is None else f"            <AltitudeMeters>{point.altitude_m:.2f}</AltitudeMeters>\n"
        speed_ext = ""
        if point.speed_mps is not None:
            speed_ext = (
                "            <Extensions>\n"
                "              <ns3:TPX>\n"
                f"                <ns3:Speed>{point.speed_mps:.3f}</ns3:Speed>\n"
                "              </ns3:TPX>\n"
                "            </Extensions>\n"
            )
        parts.append(
            "          <Trackpoint>\n"
            f"            <Time>{escape(time_iso)}</Time>\n"
            "            <Position>\n"
            f"              <LatitudeDegrees>{point.lat:.7f}</LatitudeDegrees>\n"
            f"              <LongitudeDegrees>{point.lng:.7f}</LongitudeDegrees>\n"
            "            </Position>\n"
            f"{elevation}"
            f"            <DistanceMeters>{cumulative_m:.1f}</DistanceMeters>\n"
            f"{speed_ext}"
            "          </Trackpoint>\n"
        )

    parts.append("        </Track>\n      </Lap>\n")
    parts.append("      <Creator xsi:type=\"Application_t\">\n        <Name>RunClaim</Name>\n      </Creator>\n")
    parts.append("    </Activity>\n  </Activities>\n</TrainingCenterDatabase>\n")
    return "".join(parts)


def _haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    from math import asin, cos, radians, sin, sqrt

    r = 6_371_000.0
    a = (
        sin(radians(lat2 - lat1) / 2) ** 2
        + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ** 2
    )
    return 2 * r * asin(min(1.0, sqrt(a)))


def _isoformat(value: datetime | None) -> str:
    if value is None:
        return ""
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
