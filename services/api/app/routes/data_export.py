from __future__ import annotations

import json

from fastapi import APIRouter, Depends, Response
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.models import (
    Activity,
    ActivityTag,
    BetaFeedback,
    CaptureEventModel,
    DetectedZoneModel,
    Friendship,
    GpsPointModel,
    GroupCaptureCredit,
    Kudo,
    LeaderboardEntryModel,
    NotificationLog,
    PlannedWorkout,
    PointEventModel,
    PrivacyZoneModel,
    PushToken,
    RunGroup,
    RunGroupMember,
    SavedRoute,
    SpectatorRequest,
    StravaLink,
    User,
    UserBlock,
    UserChallenge,
    UserChallengeMember,
    UserReport,
    ZoneCellModel,
)
from app.db.session import get_db
from app.services.auth import get_current_user

router = APIRouter(prefix="/auth/me", tags=["auth", "gdpr"])


@router.get("/export")
def export_my_data(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """GDPR Art. 20 (right to data portability): returns every row that
    references the current user as a single machine-readable JSON document.

    The response is delivered with a download disposition so a web client
    can save it directly; mobile clients can persist the body to a file."""
    activity_ids = [row.id for row in db.query(Activity.id).filter(Activity.user_id == user.id).all()]
    gps_points = (
        db.query(GpsPointModel).filter(GpsPointModel.activity_id.in_(activity_ids)).all()
        if activity_ids
        else []
    )
    detected_zones = (
        db.query(DetectedZoneModel).filter(DetectedZoneModel.user_id == user.id).all()
    )
    capture_events = db.query(CaptureEventModel).filter(CaptureEventModel.user_id == user.id).all()
    privacy_zones = db.query(PrivacyZoneModel).filter(PrivacyZoneModel.user_id == user.id).all()
    point_events = db.query(PointEventModel).filter(PointEventModel.user_id == user.id).all()
    leaderboard_entries = db.query(LeaderboardEntryModel).filter(LeaderboardEntryModel.user_id == user.id).all()
    owned_cells = db.query(ZoneCellModel).filter(ZoneCellModel.owner_user_id == user.id).all()
    activities = db.query(Activity).filter(Activity.user_id == user.id).all()

    # Social graph + user-generated content + integrations. Mirrors the set
    # that delete_user() erases, so the access export (Art. 15) and the
    # erasure (Art. 17) cover the same personal data. Friendships and spectator
    # grants include both sides (the user is party to the relationship); blocks
    # and reports only include the user's OWN actions, not actions taken
    # against them by others.
    friendships = db.query(Friendship).filter(
        (Friendship.requester_id == user.id) | (Friendship.addressee_id == user.id)
    ).all()
    spectator_requests = db.query(SpectatorRequest).filter(
        (SpectatorRequest.requester_id == user.id) | (SpectatorRequest.runner_id == user.id)
    ).all()
    blocks = db.query(UserBlock).filter(UserBlock.blocker_id == user.id).all()
    reports = db.query(UserReport).filter(UserReport.reporter_id == user.id).all()
    kudos_given = db.query(Kudo).filter(Kudo.user_id == user.id).all()
    saved_routes = db.query(SavedRoute).filter(SavedRoute.user_id == user.id).all()
    planned_workouts = db.query(PlannedWorkout).filter(PlannedWorkout.user_id == user.id).all()
    activity_tags = db.query(ActivityTag).filter(ActivityTag.user_id == user.id).all()
    notifications = db.query(NotificationLog).filter(NotificationLog.user_id == user.id).all()
    beta_feedback = db.query(BetaFeedback).filter(BetaFeedback.user_id == user.id).all()
    push_tokens = db.query(PushToken).filter(PushToken.user_id == user.id).all()
    challenges_created = db.query(UserChallenge).filter(UserChallenge.creator_id == user.id).all()
    challenge_memberships = db.query(UserChallengeMember).filter(UserChallengeMember.user_id == user.id).all()
    group_memberships = db.query(RunGroupMember).filter(RunGroupMember.user_id == user.id).all()
    strava_link = db.query(StravaLink).filter(StravaLink.user_id == user.id).first()
    # Groups the user created, and co-capture credits that delete_user() erases:
    # ones the user RECEIVED (co_user_id), ones on the user's OWN captures, and
    # ones inside groups the user created. Mirrors auth.delete_user exactly so
    # Art. 15 (access) and Art. 17 (erasure) cover the same rows.
    groups_created = db.query(RunGroup).filter(RunGroup.creator_id == user.id).all()
    owned_group_ids = [g.id for g in groups_created]
    capture_event_ids = [c.id for c in capture_events]
    gcc_filters = [GroupCaptureCredit.co_user_id == user.id]
    if capture_event_ids:
        gcc_filters.append(GroupCaptureCredit.capture_event_id.in_(capture_event_ids))
    if owned_group_ids:
        gcc_filters.append(GroupCaptureCredit.group_id.in_(owned_group_ids))
    group_capture_credits = db.query(GroupCaptureCredit).filter(or_(*gcc_filters)).all()

    body = {
        "schema_version": 3,
        "exported_at": _now_iso(),
        "user": {
            "id": user.id,
            "email": user.email,
            "username": user.username,
            "display_name": user.display_name,
            "movement_level": user.movement_level,
            "privacy_mode": user.privacy_mode,
            "public_profile": user.public_profile,
            "anonymous_leaderboard": user.anonymous_leaderboard,
            "onboarding_complete": user.onboarding_complete,
            "privacy_defaults": user.privacy_defaults,
            "tracking_profile": user.tracking_profile,
            "avatar_url": user.avatar_url,
            "region_code": user.region_code,
            "team_color": user.team_color,
            "bio": user.bio,
            "created_at": _iso(user.created_at),
            "updated_at": _iso(user.updated_at),
        },
        "activities": [_activity(a) for a in activities],
        "gps_points": [_gps(p) for p in gps_points],
        "detected_zones": [_detected_zone(z) for z in detected_zones],
        "capture_events": [_capture(c) for c in capture_events],
        "owned_cells": [_cell(c) for c in owned_cells],
        "privacy_zones": [_privacy_zone(z) for z in privacy_zones],
        "point_events": [_point_event(p) for p in point_events],
        "leaderboard_entries": [_leaderboard(e) for e in leaderboard_entries],
        "friendships": [_friendship(f) for f in friendships],
        "spectator_requests": [_spectator(s) for s in spectator_requests],
        "blocked_users": [_block(b) for b in blocks],
        "reports_filed": [_report(r) for r in reports],
        "kudos_given": [_kudo(k) for k in kudos_given],
        "saved_routes": [_saved_route(r) for r in saved_routes],
        "planned_workouts": [_planned(w) for w in planned_workouts],
        "activity_tags": [_tag(t) for t in activity_tags],
        "notifications": [_notification(n) for n in notifications],
        "beta_feedback": [_beta(b) for b in beta_feedback],
        "push_tokens": [_push(p) for p in push_tokens],
        "challenges_created": [_challenge(c) for c in challenges_created],
        "challenge_memberships": [_challenge_member(m) for m in challenge_memberships],
        "group_memberships": [_group_member(m) for m in group_memberships],
        "groups_created": [_group(g) for g in groups_created],
        "group_capture_credits": [_group_credit(g) for g in group_capture_credits],
        # Strava OAuth access/refresh tokens are deliberately NOT exported —
        # they are encrypted credentials, not the user's portable data.
        "strava_link": _strava(strava_link) if strava_link else None,
    }

    return Response(
        content=json.dumps(body, indent=2, default=str),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="runclaim-export-{user.id}.json"'},
    )


def _now_iso() -> str:
    """The export's own generation instant — used ONLY for `exported_at`."""
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()


def _iso(value) -> str | None:
    """Serialise a (possibly NULL) datetime column. A NULL stays NULL — the
    GDPR Art. 20 export must not fabricate a timestamp for a missing event
    (e.g. a still-pending request must not look 'responded_at' export time)."""
    if value is None:
        return None
    return value.isoformat() if hasattr(value, "isoformat") else str(value)


def _activity(a: Activity) -> dict:
    return {
        "id": a.id,
        "type": a.type,
        "started_at": _iso(a.started_at),
        "ended_at": _iso(a.ended_at),
        "duration_seconds": a.duration_seconds,
        "distance_m": a.distance_m,
        "avg_speed_kmh": a.avg_speed_kmh,
        "max_speed_kmh": a.max_speed_kmh,
        "pause_ratio": a.pause_ratio,
        "anti_cheat_score": a.anti_cheat_score,
        "analysis_status": a.analysis_status,
        "is_valid_for_capture": a.is_valid_for_capture,
    }


def _gps(p: GpsPointModel) -> dict:
    return {
        "activity_id": p.activity_id,
        "lat": p.lat,
        "lng": p.lng,
        "timestamp": _iso(p.timestamp),
        "accuracy_m": p.accuracy_m,
        "speed_mps": p.speed_mps,
    }


def _detected_zone(z: DetectedZoneModel) -> dict:
    return {
        "activity_id": z.activity_id,
        "area_m2": z.area_m2,
        "cell_count": z.cell_count,
        "is_valid": z.is_valid,
    }


def _capture(c: CaptureEventModel) -> dict:
    # The user's own capture history (events they authored, user_id == user).
    # Owner ids of OTHER parties are intentionally omitted — including them, or
    # exporting events merely referencing the user as previous/new owner, would
    # leak another runner's activity_id into this user's portable data.
    return {
        "id": c.id,
        "activity_id": c.activity_id,
        "h3_cell_id": c.h3_cell_id,
        "capture_type": c.capture_type,
        "capture_score": c.capture_score,
        "capture_mode": c.capture_mode,
        "points_awarded": c.points_awarded,
        "season_id": c.season_id,
        "created_at": _iso(c.created_at),
    }


def _cell(c: ZoneCellModel) -> dict:
    return {
        "h3_cell_id": c.h3_cell_id,
        "captured_at": _iso(c.captured_at),
        "protected_until": _iso(c.protected_until),
        "status": c.status,
    }


def _privacy_zone(z: PrivacyZoneModel) -> dict:
    return {
        "id": z.id,
        "center_lat": z.center_lat,
        "center_lng": z.center_lng,
        "radius_m": z.radius_m,
        "type": z.type,
        "public_claims_allowed": z.public_claims_allowed,
    }


def _point_event(p: PointEventModel) -> dict:
    return {
        "activity_id": p.activity_id,
        "leaderboard_type": p.leaderboard_type,
        "points": p.points,
        "created_at": _iso(p.created_at),
    }


def _leaderboard(e: LeaderboardEntryModel) -> dict:
    return {
        "season_id": e.season_id,
        "leaderboard_type": e.leaderboard_type,
        "points_total": e.points_total,
        "rank": e.rank,
    }


def _friendship(f: Friendship) -> dict:
    return {
        "requester_id": f.requester_id,
        "addressee_id": f.addressee_id,
        "status": f.status,
        "created_at": _iso(f.created_at),
        "responded_at": _iso(f.responded_at),
    }


def _spectator(s: SpectatorRequest) -> dict:
    return {
        "requester_id": s.requester_id,
        "runner_id": s.runner_id,
        "status": s.status,
        "created_at": _iso(s.created_at),
        "responded_at": _iso(s.responded_at),
    }


def _block(b: UserBlock) -> dict:
    return {"blocked_id": b.blocked_id, "created_at": _iso(b.created_at)}


def _report(r: UserReport) -> dict:
    return {
        "reported_id": r.reported_id,
        "reason": r.reason,
        "note": r.note,
        "status": r.status,
        "created_at": _iso(r.created_at),
    }


def _kudo(k: Kudo) -> dict:
    return {"activity_id": k.activity_id, "reaction": k.reaction, "created_at": _iso(k.created_at)}


def _saved_route(r: SavedRoute) -> dict:
    return {
        "id": r.id,
        "name": r.name,
        "distance_m": r.distance_m,
        "source_activity_id": r.source_activity_id,
        "created_at": _iso(r.created_at),
    }


def _planned(w: PlannedWorkout) -> dict:
    return {
        "scheduled_date": _iso(w.scheduled_date),
        "workout_type": w.workout_type,
        "target_distance_m": w.target_distance_m,
        "target_pace_sec_km": w.target_pace_sec_km,
        "note": w.note,
        "completed_at": _iso(w.completed_at),
        "completed_activity_id": w.completed_activity_id,
    }


def _tag(t: ActivityTag) -> dict:
    return {"activity_id": t.activity_id, "name": t.name, "created_at": _iso(t.created_at)}


def _notification(n: NotificationLog) -> dict:
    return {
        "category": n.category,
        "title": n.title,
        "body": n.body,
        "read_at": _iso(n.read_at),
        "created_at": _iso(n.created_at),
    }


def _beta(b: BetaFeedback) -> dict:
    return {
        "note": b.note,
        "app_version": b.app_version,
        "platform": b.platform,
        "status": b.status,
        "created_at": _iso(b.created_at),
    }


def _push(p: PushToken) -> dict:
    # The raw device token is a credential, not portable data — expose only
    # the platform and lifecycle timestamps.
    return {"platform": p.platform, "created_at": _iso(p.created_at), "last_seen_at": _iso(p.last_seen_at)}


def _challenge(c: UserChallenge) -> dict:
    return {
        "id": c.id,
        "title": c.title,
        "metric": c.metric,
        "target": c.target,
        "starts_at": _iso(c.starts_at),
        "ends_at": _iso(c.ends_at),
        "created_at": _iso(c.created_at),
    }


def _challenge_member(m: UserChallengeMember) -> dict:
    return {"challenge_id": m.challenge_id, "joined_at": _iso(m.joined_at)}


def _group_member(m: RunGroupMember) -> dict:
    return {"group_id": m.group_id, "joined_at": _iso(m.joined_at), "left_at": _iso(m.left_at)}


def _group(g: RunGroup) -> dict:
    return {
        "id": g.id,
        "name": g.name,
        "status": g.status,
        "invite_code": g.invite_code,
        "started_at": _iso(g.started_at),
        "ended_at": _iso(g.ended_at),
        "created_at": _iso(g.created_at),
    }


def _group_credit(g: GroupCaptureCredit) -> dict:
    return {
        "capture_event_id": g.capture_event_id,
        "co_user_id": g.co_user_id,
        "group_id": g.group_id,
        "h3_cell_id": g.h3_cell_id,
        "credited_at": _iso(g.credited_at),
    }


def _strava(s: StravaLink) -> dict:
    return {
        "athlete_id": s.athlete_id,
        "auto_push": s.auto_push,
        "created_at": _iso(s.created_at),
        "updated_at": _iso(s.updated_at),
    }
