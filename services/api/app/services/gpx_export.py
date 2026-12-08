"""GPX 1.1 export of a single activity.

The GPX format is broadly accepted by Garmin Connect, Komoot, Strava
(manual upload), and most other fitness platforms. We emit one `<trk>`
with a single `<trkseg>` and a `<trkpt>` per GPS point. Speed and
heading land in `<extensions>` because they aren't part of the core
schema but third-party tools tolerate them.

Output is plain text; we don't gzip here. The mobile client writes it
to a temp file and routes through expo-sharing.
"""

from __future__ import annotations

from datetime import datetime, timezone
from xml.sax.saxutils import escape

from app.db.models import Activity, GpsPointModel


GPX_HEADER = """<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="RunClaim" xmlns="http://www.topografix.com/GPX/1/1">
"""


def activity_to_gpx(activity: Activity, points: list[GpsPointModel]) -> str:
    """Returns a well-formed GPX 1.1 document as a string."""
    name = f"RunClaim {activity.type or 'activity'} {_isoformat(activity.started_at)}"
    parts: list[str] = [GPX_HEADER]
    parts.append(f"  <metadata>\n    <name>{escape(name)}</name>\n    <time>{_isoformat(activity.started_at)}</time>\n  </metadata>\n")
    parts.append(f"  <trk>\n    <name>{escape(name)}</name>\n    <type>{escape(activity.type or 'run')}</type>\n    <trkseg>\n")
    for point in points:
        time_iso = _isoformat(point.timestamp)
        elevation = "" if point.altitude_m is None else f"      <ele>{point.altitude_m:.2f}</ele>\n"
        time_tag = "" if not time_iso else f"      <time>{time_iso}</time>\n"
        ext_speed = "" if point.speed_mps is None else f"        <speed>{point.speed_mps:.3f}</speed>\n"
        ext_course = "" if point.heading is None else f"        <course>{point.heading:.1f}</course>\n"
        ext_block = ""
        if ext_speed or ext_course:
            ext_block = f"      <extensions>\n{ext_speed}{ext_course}      </extensions>\n"
        parts.append(
            f"      <trkpt lat=\"{point.lat:.7f}\" lon=\"{point.lng:.7f}\">\n"
            f"{elevation}{time_tag}{ext_block}      </trkpt>\n"
        )
    parts.append("    </trkseg>\n  </trk>\n</gpx>\n")
    return "".join(parts)


def _isoformat(value: datetime | None) -> str:
    if value is None:
        return ""
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
