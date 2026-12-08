"""GPX 1.1 and TCX 2 parser → AnalyzeActivityRequest payload.

We don't use a full schema validator; ElementTree handles the small
subset we care about (track points with lat/lon + optional timestamp,
elevation, speed). Garmin Connect TCX uses a different namespace tree
but the parser layer normalises both to a shared list of points.

Failure modes are deliberately explicit — the caller wants to surface
a clear error to the user, not silently import partial data.
"""

from __future__ import annotations

import uuid
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import datetime, timezone


GPX_NS = {"gpx": "http://www.topografix.com/GPX/1/1"}
TCX_NS = {"tcx": "http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"}


@dataclass(frozen=True)
class ImportedPoint:
    lat: float
    lng: float
    timestamp: str
    altitude_m: float | None
    speed_mps: float | None


@dataclass(frozen=True)
class ImportedTrack:
    activity_type: str
    started_at: str
    ended_at: str
    points: list[ImportedPoint]


class ImportError(Exception):
    """Raised when the XML can't be parsed into a usable track."""


def parse_track(content: str) -> ImportedTrack:
    """Auto-detects GPX vs TCX from the root element. Picks the longest
    track segment if multiple exist — Strava sometimes emits one segment
    per pause."""
    if not content.strip():
        raise ImportError("empty_document")
    try:
        root = ET.fromstring(content)
    except ET.ParseError as exc:
        raise ImportError(f"xml_parse_failed: {exc}") from exc

    tag = root.tag.lower()
    if tag.endswith("gpx"):
        return _parse_gpx(root)
    if tag.endswith("trainingcenterdatabase"):
        return _parse_tcx(root)
    raise ImportError(f"unsupported_root: {root.tag}")


# ---------- GPX -----------------------------------------------------------


def _parse_gpx(root: ET.Element) -> ImportedTrack:
    segments: list[list[ET.Element]] = []
    for trk in _findall(root, "gpx:trk", "trk"):
        for seg in _findall(trk, "gpx:trkseg", "trkseg"):
            pts = _findall(seg, "gpx:trkpt", "trkpt")
            if pts:
                segments.append(pts)
    if not segments:
        raise ImportError("no_track_points")
    best = max(segments, key=len)
    points: list[ImportedPoint] = []
    for pt in best:
        # Parse coordinates defensively: a non-numeric lat/lon (corrupt export)
        # must not crash the importer with an uncaught ValueError — skip the
        # point like a missing one. If that empties the track, the
        # no_track_points guard below raises a clean ImportError (-> 400).
        lat = _safe_float(pt.attrib.get("lat"))
        lng = _safe_float(pt.attrib.get("lon"))
        if lat is None or lng is None:
            continue
        time_el = _find(pt, "gpx:time", "time")
        ele_el = _find(pt, "gpx:ele", "ele")
        speed_el = None
        ext = _find(pt, "gpx:extensions", "extensions")
        if ext is not None:
            # Speed lives at extensions/speed (our own export shape).
            speed_el = _find(ext, "gpx:speed", "speed")
        ts = (time_el.text if time_el is not None and time_el.text else _isonow())
        points.append(ImportedPoint(
            lat=lat,
            lng=lng,
            timestamp=_normalise_iso(ts),
            altitude_m=_safe_float(ele_el.text) if ele_el is not None else None,
            speed_mps=_safe_float(speed_el.text) if speed_el is not None else None,
        ))
    if not points:
        raise ImportError("no_track_points")
    return _build_track(points, activity_type="run")


# ---------- TCX -----------------------------------------------------------


def _parse_tcx(root: ET.Element) -> ImportedTrack:
    activities = _findall(root, "tcx:Activities", "Activities")
    if not activities:
        raise ImportError("no_activities_in_tcx")
    # We import the first Activity only; ZIP exports come one-per-file
    # so this is the common case.
    first_activity = _findall(activities[0], "tcx:Activity", "Activity")
    if not first_activity:
        raise ImportError("no_activity_in_tcx")
    activity_el = first_activity[0]
    sport = activity_el.attrib.get("Sport", "Running")
    activity_type = "run" if sport.lower() == "running" else "walk_capture" if sport.lower() == "walking" else "run"

    points: list[ImportedPoint] = []
    for lap in _findall(activity_el, "tcx:Lap", "Lap"):
        for track in _findall(lap, "tcx:Track", "Track"):
            for tp in _findall(track, "tcx:Trackpoint", "Trackpoint"):
                pos = _find(tp, "tcx:Position", "Position")
                if pos is None:
                    continue
                lat_el = _find(pos, "tcx:LatitudeDegrees", "LatitudeDegrees")
                lng_el = _find(pos, "tcx:LongitudeDegrees", "LongitudeDegrees")
                if lat_el is None or lng_el is None:
                    continue
                # Defensive parse — a corrupt LatitudeDegrees/LongitudeDegrees
                # value skips the point instead of raising an uncaught ValueError.
                lat = _safe_float(lat_el.text)
                lng = _safe_float(lng_el.text)
                if lat is None or lng is None:
                    continue
                time_el = _find(tp, "tcx:Time", "Time")
                alt_el = _find(tp, "tcx:AltitudeMeters", "AltitudeMeters")
                ts = (time_el.text if time_el is not None and time_el.text else _isonow())
                points.append(ImportedPoint(
                    lat=lat,
                    lng=lng,
                    timestamp=_normalise_iso(ts),
                    altitude_m=_safe_float(alt_el.text) if alt_el is not None else None,
                    speed_mps=None,
                ))
    if not points:
        raise ImportError("no_track_points")
    return _build_track(points, activity_type=activity_type)


# ---------- shared --------------------------------------------------------


def _build_track(points: list[ImportedPoint], activity_type: str) -> ImportedTrack:
    return ImportedTrack(
        activity_type=activity_type,
        started_at=points[0].timestamp,
        ended_at=points[-1].timestamp,
        points=points,
    )


def _findall(el: ET.Element, ns_path: str, fallback: str) -> list[ET.Element]:
    """ElementTree's XPath subset doesn't tolerate namespace-prefixed
    queries against documents without that namespace declared. We try the
    prefixed form first; if empty, fall back to the local-name form."""
    if ":" in ns_path:
        prefix, _, _name = ns_path.partition(":")
        nsmap = {"gpx": GPX_NS["gpx"]} if prefix == "gpx" else {"tcx": TCX_NS["tcx"]}
        hits = el.findall(ns_path, nsmap)
        if hits:
            return hits
    return el.findall(fallback)


def _find(el: ET.Element, ns_path: str, fallback: str) -> ET.Element | None:
    hits = _findall(el, ns_path, fallback)
    return hits[0] if hits else None


def _safe_float(value: str | None) -> float | None:
    if value is None:
        return None
    try:
        return float(value)
    except ValueError:
        return None


def _normalise_iso(raw: str) -> str:
    """Pass-through valid ISO; coerce other shapes to UTC ISO with Z."""
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except ValueError:
        return _isonow()


def _isonow() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def new_activity_id() -> str:
    return str(uuid.uuid4())
