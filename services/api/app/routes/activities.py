from __future__ import annotations

from datetime import timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import CAPTURE_ANTI_CHEAT_MIN, H3_RESOLUTION
from app.core.types import GpsPoint
from app.db.session import get_db
from app.db.models import Activity, GpsPointModel
from app.repositories.activity_repository import get_or_create_user, save_activity, save_detected_zone, save_gps_points
from app.repositories.privacy_repository import list_privacy_zones
from app.schemas.activity import AnalyzeActivityRequest
from app.schemas.analysis import AnalysisResponse
from app.services.achievements import AchievementDef, newly_unlocked_after_activity, unlocked_keys
from app.services.auth import get_current_user
from app.services.fitness import weekly_progress
from app.services.leaderboards import create_point_events_for_activity, get_rank
from app.services.persistent_ownership import apply_persistent_capture
from app.services.pipeline import analyze_route
from app.services.privacy import cells_inside_privacy_zones
from app.services.push import send_to_user
from app.services.scoring import production_multiplier
from app.services.seasons import get_or_create_current_season, current_seasons

router = APIRouter(prefix="/activities", tags=["activities"])


def _as_utc(dt):
    """Coerce a possibly-naive datetime to UTC-aware. The schema accepts ISO
    timestamps without an offset; downstream season/window math assumes UTC."""
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


@router.post("/analyze", response_model=AnalysisResponse)
def analyze_activity(payload: AnalyzeActivityRequest, db: Session = Depends(get_db), user=Depends(get_current_user)) -> AnalysisResponse:
    user_id = user.id
    activity_db_id = payload.id if user_id == "dev-user" else f"{user_id}:{payload.id}"
    warnings: list[str] = []
    existing = db.query(Activity).filter(Activity.id == activity_db_id, Activity.user_id == user_id).first()
    if existing:
        warnings.append("duplicate_activity_id_no_points_awarded")
    points = [
        GpsPoint(
            lat=point.lat,
            lng=point.lng,
            timestamp=point.timestamp,
            accuracy_m=point.accuracy_m or 999,
            altitude_m=point.altitude_m,
            speed_mps=point.speed_mps,
            heading=point.heading,
            provider=point.provider,
        )
        for point in payload.points
    ]

    too_few_points = len(points) < 4
    if too_few_points:
        warnings.append("not_enough_gps_points")

    result = analyze_route(points, payload.type)
    route = result["route"]
    zone = result["zone"]
    h3_cells: set[str] = result["h3_cells"]
    private_cells = cells_inside_privacy_zones(h3_cells, list_privacy_zones(db, user_id)) if h3_cells else set()

    # A run is a "valid activity" (anti-cheat passed, enough points) whether or
    # not it formed a claimable loop. The earlier `not zone.is_valid` guard wrongly
    # demoted a *valid* closed loop that captured nothing — because every target
    # cell was protected / already owned / inside a privacy zone — into
    # `invalid_for_capture`, the same bucket as cheated / bad-GPS runs (scary
    # "not eligible" copy + 0 participation points). Capture eligibility stays
    # gated separately via has_capture_points below; this flag only picks the
    # no-capture fallback status.
    valid_activity = result["anti_cheat_score"] >= CAPTURE_ANTI_CHEAT_MIN and len(points) >= 4
    pre_status = "valid_activity_no_capture" if valid_activity else "invalid_for_capture"
    get_or_create_user(db, user_id)
    weekly = get_or_create_current_season(db, "weekly")
    monthly = get_or_create_current_season(db, "monthly")
    weekly_before = get_rank(db, user_id, weekly)
    monthly_before = get_rank(db, user_id, monthly)
    # Badges that flip locked → unlocked on this run. Stays empty on the
    # re-analyze path (existing activity) — nothing new can unlock there.
    newly_unlocked: list[AchievementDef] = []
    if existing:
        capture_result = None
        status = existing.analysis_status
        points_added = 0
        captured_cells = 0
    else:
        # Snapshot achievements BEFORE saving the activity so we can diff
        # afterwards and push a notification per newly unlocked badge.
        achievements_before = unlocked_keys(db, user_id)
        # Same trick for the weekly goal: capture pre-activity state so we
        # only push the "Wochenziel erreicht" notification when THIS run
        # was the one that crossed the line.
        weekly_goal_before = weekly_progress(db, user)
        save_activity(db, activity_db_id, user_id, payload.type.value, payload.started_at, payload.ended_at, route, result["anti_cheat_score"], zone, bool(result["is_capture_eligible"]), pre_status)
        save_gps_points(db, activity_db_id, points)
        save_detected_zone(db, activity_db_id, user_id, zone, len(h3_cells), result["capture_score"])
        capture_mode = result.get("capture_mode", "loop")
        # Never mutate territory for a sub-4-point run: it's flagged "error"
        # below and earns no leaderboard points, so capturing cells here would
        # transfer ownership + write CaptureEvents that the points pipeline then
        # skips (status=="error" → create_point_events_for_activity is bypassed),
        # leaving cells "captured" but worth nothing. Loop mode already returns
        # no cells under 4 points; this also closes the touch/walk_capture path.
        capture_result = apply_persistent_capture(db, h3_cells, private_cells, user_id, activity_db_id, result["capture_score"], capture_mode=capture_mode) if (h3_cells and not too_few_points) else None
        has_capture_points = bool(result["is_capture_eligible"] and h3_cells and capture_result and (capture_result.captured_cells or capture_result.refreshed_cells))
        status = "valid_capture" if has_capture_points else pre_status
        if too_few_points:
            status = "error"
        activity = save_activity(db, activity_db_id, user_id, payload.type.value, payload.started_at, payload.ended_at, route, result["anti_cheat_score"], zone, bool(result["is_capture_eligible"]), status)
        activity_points = 5 if status == "valid_activity_no_capture" else 0
        # Attribute points to the season the run actually happened in
        # (started_at), NOT when it was uploaded/analyzed. A Sunday-night run
        # synced after midnight would otherwise land on the next week's
        # leaderboard. Mirrors /recap + /stats which already key off started_at.
        run_moment = _as_utc(payload.started_at)
        points_added = create_point_events_for_activity(db, activity, current_seasons(db, run_moment), activity_points) if status != "invalid_for_capture" and status != "error" else 0
        captured_cells = capture_result.captured_cells if capture_result else 0
        # Group co-capture credits — best-effort. The credit is purely a
        # stats / achievement marker, the cell stays single-owner. Centre the
        # ±window on the capture moment (the run's end), not the upload time —
        # otherwise a delayed sync misses co-members whose GPS points are
        # timestamped at the real activity time.
        if capture_result and capture_result.captured_cells and h3_cells:
            from app.services.group_capture_credit import credit_group_co_members
            credit_group_co_members(db, user_id, activity_db_id, h3_cells, now=_as_utc(payload.ended_at or payload.started_at))
        # Region-tag the activity from the first GPS point so regional
        # tournaments can aggregate even when the user's profile region
        # is unset. Best-effort — null is fine if the point falls outside
        # our known bbox table. We query the managed row instead of mutating
        # `activity` directly because save_activity goes through db.merge,
        # which leaves the returned object detached from the session.
        if points:
            from app.services.regions import detect_region
            tagged = db.get(Activity, activity_db_id)
            if tagged is not None:
                tagged.region_code = detect_region(points[0].lat, points[0].lng)
        db.commit()
        # Mark any matching planned workout complete (links activity_id).
        try:
            from app.routes.planner import mark_completed_for_activity
            saved = db.get(Activity, activity_db_id)
            if saved is not None:
                mark_completed_for_activity(db, saved)
        except Exception:
            pass
        newly_unlocked = _notify_new_achievements(db, user_id, achievements_before)
        _notify_weekly_goal_hit(db, user, weekly_goal_before)
        if status in ("valid_capture", "valid_activity_no_capture"):
            from app.services.strava import maybe_auto_push
            maybe_auto_push(db, user_id, activity)
            # Team-challenge push fires once per (color, metric, week). Safe
            # to call every analyze — the completed_at column is the guard.
            from app.services.challenges import check_and_notify_completion
            check_and_notify_completion(db, user_id)

    label = _anti_cheat_label(result["anti_cheat_score"])
    public_message = _public_message(status)
    avg_pace = round(route.duration_seconds / (route.distance_m / 1000)) if route.distance_m > 0 else 0
    weekly_after = get_rank(db, user_id, weekly)
    monthly_after = get_rank(db, user_id, monthly)

    return AnalysisResponse(
        activity_id=payload.id,
        analysis_status=status,
        activity_type=payload.type,
        backend_metrics={
            "distance_m": route.distance_m,
            "duration_seconds": route.duration_seconds,
            "moving_duration_seconds": route.moving_duration_seconds,
            "avg_speed_kmh": route.avg_speed_kmh,
            "max_speed_kmh": route.max_speed_kmh,
            "avg_pace_sec_km": avg_pace,
            "pause_ratio": route.pause_ratio,
            "gps_quality_score": route.gps_quality_score,
        },
        anti_cheat={
            "score": result["anti_cheat_score"],
            "label": label,
            "is_capture_eligible": bool(result["is_capture_eligible"]),
            "public_message": public_message,
        },
        zone={
            "detected": bool(zone.polygon_lng_lat),
            "is_valid": zone.is_valid,
            "area_m2": zone.area_m2 if zone.polygon_lng_lat else None,
            "perimeter_m": zone.perimeter_m if zone.polygon_lng_lat else None,
            "h3_resolution": H3_RESOLUTION if h3_cells else None,
            "cell_count": len(h3_cells),
            "claim_integrity": zone.claim_integrity,
            "invalid_reason": zone.invalid_reason,
        },
        capture={
            "captured_cells": captured_cells,
            "neutral_cells": capture_result.neutral_cells if capture_result else 0,
            "takeover_cells": capture_result.takeover_cells if capture_result else 0,
            "refreshed_cells": capture_result.refreshed_cells if capture_result else 0,
            "protected_cells_blocked": capture_result.protected_cells_blocked if capture_result else 0,
            "private_cells": len(private_cells),
        },
        scoring={
            "capture_score": result["capture_score"],
            "instant_points": capture_result.points_awarded if capture_result else 0,
            "production_preview_per_hour": float(captured_cells),
            "decay_multiplier_now": production_multiplier(0),
        },
        leaderboard={
            "weekly_rank_before": weekly_before,
            "weekly_rank_after": weekly_after,
            "weekly_points_added": points_added,
            "monthly_rank_before": monthly_before,
            "monthly_rank_after": monthly_after,
            "monthly_points_added": points_added,
        },
        debug={"warnings": warnings},
        unlocked_achievements=[
            {
                "key": badge.key,
                "title": badge.title,
                "description": badge.description,
                "tier": badge.tier,
                "category": badge.category,
            }
            for badge in newly_unlocked
        ],
    )


from pydantic import BaseModel, Field as PydField


@router.get("")
def list_activities(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    tag: str | None = Query(default=None, max_length=40),
    activity_type: str | None = Query(default=None, max_length=32),
    min_distance_m: float | None = Query(default=None, ge=0),
    max_distance_m: float | None = Query(default=None, ge=0),
    from_date: str | None = Query(default=None, description="ISO-8601 lower bound (inclusive)"),
    to_date: str | None = Query(default=None, description="ISO-8601 upper bound (exclusive)"),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> dict:
    from datetime import datetime as _dt
    from app.db.models import ActivityTag as _ActivityTag

    query = db.query(Activity).filter(Activity.user_id == user.id)
    if activity_type:
        query = query.filter(Activity.type == activity_type)
    if min_distance_m is not None:
        query = query.filter(Activity.distance_m >= min_distance_m)
    if max_distance_m is not None:
        query = query.filter(Activity.distance_m <= max_distance_m)
    if from_date:
        try:
            lower = _dt.fromisoformat(from_date.replace("Z", "+00:00"))
            query = query.filter(Activity.started_at >= lower)
        except ValueError:
            raise HTTPException(status_code=400, detail="invalid_from_date")
    if to_date:
        try:
            upper = _dt.fromisoformat(to_date.replace("Z", "+00:00"))
            query = query.filter(Activity.started_at < upper)
        except ValueError:
            raise HTTPException(status_code=400, detail="invalid_to_date")
    if tag:
        tagged_ids = [
            row[0]
            for row in db.query(_ActivityTag.activity_id)
            .filter(_ActivityTag.user_id == user.id, func.lower(_ActivityTag.name) == tag.strip().lower())
            .all()
        ]
        # When tag has zero matches we still want a deterministic empty list
        # rather than a database NULL semantics surprise.
        query = query.filter(Activity.id.in_(tagged_ids or [""]))

    rows = (
        query.order_by(Activity.started_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return {
        "items": [
            {
                "id": _strip_user_prefix(row.id, user.id),
                "type": row.type,
                "started_at": row.started_at.isoformat() if row.started_at else None,
                "ended_at": row.ended_at.isoformat() if row.ended_at else None,
                "duration_seconds": row.duration_seconds,
                "distance_m": row.distance_m,
                "avg_speed_kmh": row.avg_speed_kmh,
                "anti_cheat_score": row.anti_cheat_score,
                "analysis_status": row.analysis_status,
                "is_valid_for_capture": row.is_valid_for_capture,
            }
            for row in rows
        ],
    }


@router.get("/public/{owner_id}/{activity_id}")
def get_public_activity_route(
    owner_id: str,
    activity_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> dict:
    """Read-only access to another user's route polyline for the rerun
    feature. Only allowed when the owner explicitly opted into public routes
    (privacy_defaults.publicRoute). 404 otherwise so we don't leak existence.
    """
    import json
    from app.db.models import User as UserModel
    owner = db.get(UserModel, owner_id)
    if owner is None:
        raise HTTPException(status_code=404, detail="activity_not_found")
    defaults: dict = {}
    if owner.privacy_defaults:
        try:
            defaults = json.loads(owner.privacy_defaults) or {}
        except (ValueError, TypeError):
            defaults = {}
    if not bool(defaults.get("publicRoute")):
        raise HTTPException(status_code=404, detail="activity_not_found")
    candidates = [activity_id, f"{owner_id}:{activity_id}"]
    row = (
        db.query(Activity)
        .filter(Activity.id.in_(candidates), Activity.user_id == owner_id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="activity_not_found")
    points = (
        db.query(GpsPointModel)
        .filter(GpsPointModel.activity_id == row.id)
        .order_by(GpsPointModel.timestamp.asc())
        .all()
    )
    if bool(defaults.get("hideStartEnd")):
        from app.services.route_privacy import trim_polyline_ends
        points = trim_polyline_ends(points)
    owner_label = f"runner-{owner.id[:8]}" if owner.anonymous_leaderboard else owner.username
    return {
        "id": _strip_user_prefix(row.id, owner_id),
        "owner_id": owner_id,
        "owner_username": owner_label,
        "type": row.type,
        "distance_m": row.distance_m,
        "duration_seconds": row.duration_seconds,
        "avg_pace_sec_km": row.avg_pace_sec_km,
        "points": [
            {"lat": p.lat, "lng": p.lng, "timestamp": p.timestamp.isoformat() if p.timestamp else None}
            for p in points
        ],
    }


class ImportBody(BaseModel):
    """Free-form XML upload — GPX 1.1 or TCX 2."""
    content: str = PydField(min_length=20, max_length=10_000_000)


@router.post("/import")
def import_track(
    payload: ImportBody,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> dict:
    """Parses GPX or TCX and feeds it through the normal analyze pipeline.
    Returns the freshly-created activity payload so the client can navigate
    straight to it."""
    from app.services.gpx_import import ImportError as _GpxImportError, new_activity_id, parse_track
    from datetime import datetime as _dt

    try:
        track = parse_track(payload.content)
    except _GpxImportError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    started = _dt.fromisoformat(track.started_at.replace("Z", "+00:00"))
    ended = _dt.fromisoformat(track.ended_at.replace("Z", "+00:00"))
    duration = max(1.0, (ended - started).total_seconds())

    analyze_payload = AnalyzeActivityRequest(
        id=new_activity_id(),
        type=track.activity_type,  # type: ignore[arg-type]
        started_at=started,
        ended_at=ended,
        duration_seconds=duration,
        distance_m=0.0,
        avg_speed_kmh=0.0,
        max_speed_kmh=0.0,
        avg_pace_sec_km=0.0,
        points=[
            {
                "lat": p.lat,
                "lng": p.lng,
                "timestamp": p.timestamp,
                "altitude_m": p.altitude_m,
                "speed_mps": p.speed_mps,
                "provider": "imported",
            }
            for p in track.points
        ],
    )
    response = analyze_activity(analyze_payload, db=db, user=user)
    return {
        "imported": True,
        "activity_id": response.activity_id,
        "analysis_status": response.analysis_status,
        "point_count": len(track.points),
    }


@router.get("/{activity_id}/gpx")
def get_activity_gpx(
    activity_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> Response:
    """Returns the activity as a GPX 1.1 document the user can hand off to
    Garmin Connect / Komoot / manual Strava upload. Owner-only — no public
    sharing here, the privacy gate is the same as GET /activities/{id}."""
    from app.services.gpx_export import activity_to_gpx

    candidate_ids = [activity_id, f"{user.id}:{activity_id}"]
    row = (
        db.query(Activity)
        .filter(Activity.id.in_(candidate_ids), Activity.user_id == user.id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="activity_not_found")
    points = (
        db.query(GpsPointModel)
        .filter(GpsPointModel.activity_id == row.id)
        .order_by(GpsPointModel.timestamp.asc())
        .all()
    )
    xml = activity_to_gpx(row, points)
    filename = f"runclaim-{_strip_user_prefix(row.id, user.id)[:12]}.gpx"
    return Response(
        content=xml,
        media_type="application/gpx+xml",
        headers={"Content-Disposition": f"attachment; filename=\"{filename}\""},
    )


@router.get("/{activity_id}/tcx")
def get_activity_tcx(
    activity_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> Response:
    """TCX 2 export. Same ownership gate as GPX. Useful for Garmin Connect
    users who want richer per-trackpoint distance / speed than GPX carries."""
    from app.services.tcx_export import activity_to_tcx

    candidate_ids = [activity_id, f"{user.id}:{activity_id}"]
    row = (
        db.query(Activity)
        .filter(Activity.id.in_(candidate_ids), Activity.user_id == user.id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="activity_not_found")
    points = (
        db.query(GpsPointModel)
        .filter(GpsPointModel.activity_id == row.id)
        .order_by(GpsPointModel.timestamp.asc())
        .all()
    )
    xml = activity_to_tcx(row, points)
    filename = f"runclaim-{_strip_user_prefix(row.id, user.id)[:12]}.tcx"
    return Response(
        content=xml,
        media_type="application/vnd.garmin.tcx+xml",
        headers={"Content-Disposition": f"attachment; filename=\"{filename}\""},
    )


@router.get("/export-bulk")
def bulk_export(
    fmt: str = Query("gpx", pattern="^(gpx|tcx)$"),
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> Response:
    """Streams a ZIP of every owned activity in the chosen format (gpx|tcx).
    Owner-only. Filenames are runclaim-<short>.<ext> so they unzip cleanly
    into a single folder. Designed for full-history backup before switching
    devices or as a complement to the GDPR export."""
    import io
    import zipfile

    from app.services.gpx_export import activity_to_gpx
    from app.services.tcx_export import activity_to_tcx

    activities = (
        db.query(Activity)
        .filter(Activity.user_id == user.id, Activity.analysis_status != "error")
        .order_by(Activity.started_at.desc())
        .all()
    )

    buffer = io.BytesIO()
    encoder = activity_to_tcx if fmt == "tcx" else activity_to_gpx
    media_ext = fmt
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        for row in activities:
            points = (
                db.query(GpsPointModel)
                .filter(GpsPointModel.activity_id == row.id)
                .order_by(GpsPointModel.timestamp.asc())
                .all()
            )
            short = _strip_user_prefix(row.id, user.id)[:12]
            zf.writestr(f"runclaim-{short}.{media_ext}", encoder(row, points))

    archive_name = f"runclaim-export-{fmt}.zip"
    return Response(
        content=buffer.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f"attachment; filename=\"{archive_name}\""},
    )


@router.get("/{activity_id}/splits")
def get_activity_splits(
    activity_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> dict:
    """Per-km splits for the activity. Includes a pace_zone (1-5) per row,
    relative to the activity's overall average pace — useful for colouring
    the route polyline."""
    from app.services.splits import compute_splits

    candidate_ids = [activity_id, f"{user.id}:{activity_id}"]
    row = (
        db.query(Activity)
        .filter(Activity.id.in_(candidate_ids), Activity.user_id == user.id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="activity_not_found")
    points = (
        db.query(GpsPointModel)
        .filter(GpsPointModel.activity_id == row.id)
        .order_by(GpsPointModel.timestamp.asc())
        .all()
    )
    splits = compute_splits(points)
    if not splits:
        return {"splits": [], "fastest_index": None}
    fastest = min((s for s in splits if not s.partial), key=lambda s: s.avg_pace_sec_km, default=None)
    return {
        "splits": [
            {
                "index": s.index,
                "distance_m": s.distance_m,
                "duration_s": s.duration_s,
                "avg_speed_mps": s.avg_speed_mps,
                "avg_pace_sec_km": s.avg_pace_sec_km,
                "pace_zone": s.pace_zone,
                "partial": s.partial,
                "started_at": s.started_at,
            }
            for s in splits
        ],
        "fastest_index": fastest.index if fastest else None,
    }


@router.get("/{activity_id}")
def get_activity(
    activity_id: str,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> dict:
    # Mobile passes the raw client-side id; persistence prefixes it with the
    # user id for non-dev users, so we try both variants.
    candidate_ids = [activity_id, f"{user.id}:{activity_id}"]
    row = (
        db.query(Activity)
        .filter(Activity.id.in_(candidate_ids), Activity.user_id == user.id)
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="activity_not_found")
    points = (
        db.query(GpsPointModel)
        .filter(GpsPointModel.activity_id == row.id)
        .order_by(GpsPointModel.timestamp.asc())
        .all()
    )
    return {
        "id": _strip_user_prefix(row.id, user.id),
        "type": row.type,
        "started_at": row.started_at.isoformat() if row.started_at else None,
        "ended_at": row.ended_at.isoformat() if row.ended_at else None,
        "duration_seconds": row.duration_seconds,
        "distance_m": row.distance_m,
        "avg_speed_kmh": row.avg_speed_kmh,
        "anti_cheat_score": row.anti_cheat_score,
        "analysis_status": row.analysis_status,
        "is_valid_for_capture": row.is_valid_for_capture,
        "points": [
            {
                "lat": p.lat,
                "lng": p.lng,
                "timestamp": p.timestamp.isoformat() if p.timestamp else None,
                "accuracy_m": p.accuracy_m,
                "speed_mps": p.speed_mps,
            }
            for p in points
        ],
    }


def _strip_user_prefix(activity_id: str, user_id: str) -> str:
    prefix = f"{user_id}:"
    return activity_id[len(prefix):] if activity_id.startswith(prefix) else activity_id


def _notify_weekly_goal_hit(db, user, before) -> None:
    """Send a one-time-per-week push when the user's distance or run-count
    weekly goal flips from "below" to "at-or-above" with this activity.
    Either-goal completion counts; both crossed at once gets one push that
    says both."""
    try:
        after = weekly_progress(db, user)
        msgs: list[str] = []
        if (
            before.distance_goal_m
            and before.distance_m < before.distance_goal_m
            and after.distance_m >= after.distance_goal_m
        ):
            km = (after.distance_goal_m or 0) / 1000
            msgs.append(f"{km:.0f} km Wochenziel erreicht")
        if (
            before.run_count_goal
            and before.run_count < before.run_count_goal
            and after.run_count >= after.run_count_goal
        ):
            msgs.append(f"{after.run_count_goal} Läufe diese Woche")
        if not msgs:
            return
        send_to_user(
            db,
            user_id=user.id,
            title="🎯 Wochenziel erreicht",
            body=" · ".join(msgs),
            category="goal_completed",
            data={"distance_goal_m": after.distance_goal_m, "run_count_goal": after.run_count_goal},
        )
    except Exception:
        pass


def _notify_new_achievements(db: Session, user_id: str, before: set[str]) -> list[AchievementDef]:
    """Push once per achievement that just unlocked AND return the list so
    the analyze response can fire the in-app celebration. The diff is
    computed first; each push is best-effort and must never break the
    analyze response (or drop a badge from the returned list)."""
    try:
        newly = newly_unlocked_after_activity(db, user_id, before)
    except Exception:
        return []
    for badge in newly:
        try:
            send_to_user(
                db,
                user_id=user_id,
                title=f"🏅 {badge.title}",
                body=badge.description,
                category="achievement",
                data={"achievement_key": badge.key, "tier": badge.tier},
            )
        except Exception:
            pass
    return newly


def _anti_cheat_label(score: int) -> str:
    if score >= 90:
        return "verified"
    if score >= 75:
        return "valid"
    if score >= 70:
        return "reduced"
    return "not_eligible"


def _public_message(status: str) -> str:
    if status == "valid_capture":
        return "Activity analyzed. Territory capture was calculated by the backend."
    if status == "valid_activity_no_capture":
        # Covers both an open route (no loop) and a valid loop whose cells were
        # all protected / already owned / inside a privacy zone.
        return "Activity valid, but no new territory was captured."
    if status == "invalid_for_capture":
        return "Activity saved, but not eligible for territory capture."
    return "Activity could not be analyzed. Check GPS data and try again."
