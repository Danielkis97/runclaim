from __future__ import annotations

from datetime import date, datetime, timezone

import h3
from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint, event
from sqlalchemy import false as sa_false
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    username: Mapped[str | None] = mapped_column(String, unique=True)
    email: Mapped[str | None] = mapped_column(String, unique=True)
    password_hash: Mapped[str | None] = mapped_column(String)
    display_name: Mapped[str | None] = mapped_column(String)
    movement_level: Mapped[str | None] = mapped_column(String)
    privacy_mode: Mapped[str | None] = mapped_column(String)
    public_profile: Mapped[bool] = mapped_column(Boolean, default=True)
    # Opt-in: when True, strangers who can see the public profile also see the
    # lifetime stats block. Self + accepted friends always see stats. Default
    # False — stats are private until the user chooses to surface them.
    show_public_stats: Mapped[bool] = mapped_column(Boolean, default=False)
    anonymous_leaderboard: Mapped[bool] = mapped_column(Boolean, default=False)
    # Master switch for ALL live-position visibility (spectators AND group
    # buddy-view). Default OFF — opt-in. Enforced server-side in spectate.py.
    allow_spectators: Mapped[bool] = mapped_column(Boolean, server_default=sa_false(), default=False)
    onboarding_complete: Mapped[bool] = mapped_column(Boolean, default=False)
    privacy_defaults: Mapped[str | None] = mapped_column(Text)
    tracking_profile: Mapped[str | None] = mapped_column(String(32))
    avatar_url: Mapped[str | None] = mapped_column(Text)
    gps_retention_days: Mapped[int | None] = mapped_column(Integer)
    oauth_provider: Mapped[str | None] = mapped_column(String(16))
    oauth_subject: Mapped[str | None] = mapped_column(String(255))
    weight_kg: Mapped[float | None] = mapped_column(Float)
    height_cm: Mapped[int | None] = mapped_column(Integer)
    birth_year: Mapped[int | None] = mapped_column(Integer)
    weekly_distance_goal_m: Mapped[float | None] = mapped_column(Float)
    weekly_run_count_goal: Mapped[int | None] = mapped_column(Integer)
    region_code: Mapped[str | None] = mapped_column(String(6))
    team_color: Mapped[str | None] = mapped_column(String(16))
    team_color_changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # When the user last changed their home Bundesland (region_code). Anchors the
    # 14-day change cooldown so the Bundesland battle can't be bandwagon-gamed.
    region_code_changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    muted_push_categories: Mapped[str | None] = mapped_column(String(255))
    bio: Mapped[str | None] = mapped_column(String(280))
    pinned_activity_id: Mapped[str | None] = mapped_column(String)
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    # Soft-ban flag: account is kept (email/username stay reserved so the
    # banned user cannot re-register), but all auth entry-points reject the
    # account with 403 account_banned.  token_version is bumped on ban to
    # immediately invalidate any outstanding JWT.
    is_banned: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=sa_false(), default=False)
    banned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Bumped to invalidate every outstanding JWT for this user (logout,
    # password reset, password change). The token carries the value it was
    # minted with as the "tv" claim; get_current_user rejects any token whose
    # tv != the user's current token_version.
    token_version: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0", default=0)
    # Streak insurance: format YYYY-MM. When set, the streak compute treats
    # one missing day inside that calendar month as a freebie. Auto-set when
    # the streak math would otherwise have broken; never editable by the
    # client. One grace per month, no carry-over.
    streak_grace_used_month: Mapped[str | None] = mapped_column(String(7))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"
    token: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class AccountDeletionToken(Base):
    __tablename__ = "account_deletion_tokens"
    token: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class Kudo(Base):
    __tablename__ = "kudos"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    activity_id: Mapped[str] = mapped_column(String, ForeignKey("activities.id", ondelete="CASCADE"))
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    # Reaction emoji key: clap / strong / fire / wow / fast. One row per
    # (activity_id, user_id) — changing reaction updates the existing row
    # rather than inserting a new one.
    reaction: Mapped[str] = mapped_column(String(8), default="clap", server_default="clap")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)

    __table_args__ = (UniqueConstraint("activity_id", "user_id", name="uq_kudo_activity_user"),)


class SpectatorRequest(Base):
    __tablename__ = "spectator_requests"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    requester_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    runner_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(16))  # pending / accepted / declined
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # One request row per (requester, runner). Re-issuing flips the existing row
    # back to pending rather than inserting a second — the route relies on this
    # to enforce the decline cooldown and to keep the runner's request list clean.
    __table_args__ = (UniqueConstraint("requester_id", "runner_id", name="uq_spectator_request"),)


class RunGroup(Base):
    __tablename__ = "run_groups"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(80))
    creator_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(16), default="lobby")  # lobby / active / finished
    invite_code: Mapped[str] = mapped_column(String(12), unique=True)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class RunGroupMember(Base):
    __tablename__ = "run_group_members"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    group_id: Mapped[int] = mapped_column(Integer, ForeignKey("run_groups.id", ondelete="CASCADE"))
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    left_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class GroupCaptureCredit(Base):
    __tablename__ = "group_capture_credits"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    capture_event_id: Mapped[int] = mapped_column(Integer, ForeignKey("capture_events.id", ondelete="CASCADE"))
    co_user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    group_id: Mapped[int] = mapped_column(Integer, ForeignKey("run_groups.id", ondelete="CASCADE"))
    h3_cell_id: Mapped[str] = mapped_column(String)
    credited_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class LivePosition(Base):
    __tablename__ = "live_positions"
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    activity_id: Mapped[str] = mapped_column(String(80))
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    accuracy_m: Mapped[float | None] = mapped_column(Float)
    speed_mps: Mapped[float | None] = mapped_column(Float)
    heading: Mapped[float | None] = mapped_column(Float)
    distance_m: Mapped[float] = mapped_column(Float, default=0.0)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0)
    activity_type: Mapped[str | None] = mapped_column(String(16))
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class Friendship(Base):
    __tablename__ = "friendships"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    requester_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    addressee_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(16))  # pending / accepted / declined
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PushToken(Base):
    __tablename__ = "push_tokens"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    expo_token: Mapped[str] = mapped_column(String(255))
    platform: Mapped[str | None] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class SavedRoute(Base):
    __tablename__ = "saved_routes"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(120))
    polyline_json: Mapped[str] = mapped_column(Text)
    distance_m: Mapped[float] = mapped_column(Float, default=0.0)
    source_activity_id: Mapped[str | None] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class UserBlock(Base):
    __tablename__ = "user_blocks"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    blocker_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    blocked_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class UserReport(Base):
    __tablename__ = "user_reports"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reporter_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    reported_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    reason: Mapped[str] = mapped_column(String(64))
    note: Mapped[str | None] = mapped_column(String(500))
    status: Mapped[str] = mapped_column(String(16), default="open")  # open / reviewed / dismissed
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class PlannedWorkout(Base):
    __tablename__ = "planned_workouts"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    scheduled_date: Mapped[date] = mapped_column(Date)
    workout_type: Mapped[str] = mapped_column(String(32))  # easy / tempo / intervals / long / rest
    target_distance_m: Mapped[float | None] = mapped_column(Float)
    target_pace_sec_km: Mapped[int | None] = mapped_column(Integer)
    note: Mapped[str | None] = mapped_column(String(500))
    reminder_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_activity_id: Mapped[str | None] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class UserChallenge(Base):
    __tablename__ = "user_challenges"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    creator_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    title: Mapped[str] = mapped_column(String(80))
    metric: Mapped[str] = mapped_column(String(32))  # distance_m / captures / activities / streak_days
    target: Mapped[float] = mapped_column(Float)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class UserChallengeMember(Base):
    __tablename__ = "user_challenge_members"
    __table_args__ = (
        UniqueConstraint("challenge_id", "user_id", name="ix_user_challenge_members_unique"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    challenge_id: Mapped[int] = mapped_column(Integer, ForeignKey("user_challenges.id", ondelete="CASCADE"))
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class BetaFeedback(Base):
    __tablename__ = "beta_feedback"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    note: Mapped[str] = mapped_column(Text)
    app_version: Mapped[str | None] = mapped_column(String(32))
    platform: Mapped[str | None] = mapped_column(String(16))
    status: Mapped[str] = mapped_column(String(16), default="open")  # open / reviewed / fixed
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class ActivityTag(Base):
    __tablename__ = "activity_tags"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    activity_id: Mapped[str] = mapped_column(String, ForeignKey("activities.id", ondelete="CASCADE"))
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(40))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class NotificationLog(Base):
    __tablename__ = "notification_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"))
    category: Mapped[str] = mapped_column(String(32))
    title: Mapped[str] = mapped_column(String(255))
    body: Mapped[str] = mapped_column(String(500))
    data_json: Mapped[str | None] = mapped_column(Text)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    # Optional fire-once idempotency key (e.g. "<user>:<category>:<day_or_week>").
    # Only the cron reminder senders set it; everything else leaves it NULL.
    # The unique constraint is the *real* dedup guard — multiple NULLs are
    # allowed (NULLs are distinct in a unique index on both SQLite and
    # Postgres), so it never collides for the unkeyed notification flows.
    dedup_key: Mapped[str | None] = mapped_column(String(96))
    __table_args__ = (UniqueConstraint("dedup_key", name="uq_notification_log_dedup"),)


class Activity(Base):
    __tablename__ = "activities"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"))
    type: Mapped[str] = mapped_column(String)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    duration_seconds: Mapped[int] = mapped_column(Integer)
    moving_duration_seconds: Mapped[int] = mapped_column(Integer)
    distance_m: Mapped[float] = mapped_column(Float)
    avg_speed_kmh: Mapped[float] = mapped_column(Float)
    max_speed_kmh: Mapped[float] = mapped_column(Float)
    avg_pace_sec_km: Mapped[int] = mapped_column(Integer)
    pause_ratio: Mapped[float] = mapped_column(Float)
    gps_quality_score: Mapped[float] = mapped_column(Float)
    sensor_quality_score: Mapped[float | None] = mapped_column(Float)
    anti_cheat_score: Mapped[int] = mapped_column(Integer)
    claim_integrity: Mapped[float] = mapped_column(Float)
    is_valid_for_capture: Mapped[bool] = mapped_column(Boolean)
    analysis_status: Mapped[str] = mapped_column(String)
    invalid_reason: Mapped[str | None] = mapped_column(String)
    season_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("seasons.id"))
    strava_activity_id: Mapped[str | None] = mapped_column(String(64))
    region_code: Mapped[str | None] = mapped_column(String(6))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class TeamChallenge(Base):
    __tablename__ = "team_challenges"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    team_color: Mapped[str] = mapped_column(String(16))
    metric: Mapped[str] = mapped_column(String(32))
    target: Mapped[int] = mapped_column(Integer)
    period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    period_end: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class StravaLink(Base):
    __tablename__ = "strava_links"
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    athlete_id: Mapped[str] = mapped_column(String(64), unique=True)
    # Stored Fernet-encrypted (see services/token_crypto.py). Text (unbounded)
    # rather than String(255) so a longer Strava token can never truncate the
    # ciphertext on Postgres — see migration 0045.
    access_token: Mapped[str] = mapped_column(Text)
    refresh_token: Mapped[str] = mapped_column(Text)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    auto_push: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class GpsPointModel(Base):
    __tablename__ = "gps_points"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    activity_id: Mapped[str] = mapped_column(String, ForeignKey("activities.id"))
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    accuracy_m: Mapped[float | None] = mapped_column(Float)
    altitude_m: Mapped[float | None] = mapped_column(Float)
    speed_mps: Mapped[float | None] = mapped_column(Float)
    heading: Mapped[float | None] = mapped_column(Float)
    provider: Mapped[str | None] = mapped_column(String)
    is_outlier: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class DetectedZoneModel(Base):
    __tablename__ = "detected_zones"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    activity_id: Mapped[str] = mapped_column(String, ForeignKey("activities.id"))
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"))
    polygon: Mapped[str | None] = mapped_column(Text)
    area_m2: Mapped[float] = mapped_column(Float)
    perimeter_m: Mapped[float] = mapped_column(Float)
    h3_resolution: Mapped[int] = mapped_column(Integer)
    cell_count: Mapped[int] = mapped_column(Integer)
    claim_integrity: Mapped[float] = mapped_column(Float)
    capture_score: Mapped[float] = mapped_column(Float)
    is_valid: Mapped[bool] = mapped_column(Boolean)
    invalid_reason: Mapped[str | None] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class ZoneCellModel(Base):
    __tablename__ = "zone_cells"
    h3_cell_id: Mapped[str] = mapped_column(String, primary_key=True)
    owner_user_id: Mapped[str | None] = mapped_column(String, ForeignKey("users.id"))
    captured_activity_id: Mapped[str | None] = mapped_column(String, ForeignKey("activities.id"))
    captured_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    protected_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String, default="neutral")
    base_value: Mapped[float] = mapped_column(Float, default=1.0)
    current_multiplier: Mapped[float] = mapped_column(Float, default=1.0)
    last_scored_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    lifetime_owner_count: Mapped[int] = mapped_column(Integer, default=0)
    privacy_status: Mapped[str | None] = mapped_column(String)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    # Cached cell-centre coordinates (derived from h3_cell_id) so the map bbox
    # query filters in SQL on an index instead of loading every cell and
    # computing h3->latlng in Python. Kept in sync by the event below.
    lat: Mapped[float | None] = mapped_column(Float)
    lng: Mapped[float | None] = mapped_column(Float)

    __table_args__ = (Index("ix_zone_cells_lat_lng", "lat", "lng"),)


@event.listens_for(ZoneCellModel, "before_insert")
@event.listens_for(ZoneCellModel, "before_update")
def _zone_cell_fill_latlng(_mapper, _connection, target: "ZoneCellModel") -> None:
    """Derive lat/lng from the (immutable) h3_cell_id. Runs after db.merge so an
    incoming object without lat/lng can't null the cached centre. Guarded by
    is_valid_cell: real cells are always valid h3 ids, but tests may seed
    synthetic ids — those just get no cached centre (and won't match a bbox)."""
    if target.h3_cell_id and h3.is_valid_cell(target.h3_cell_id):
        target.lat, target.lng = h3.cell_to_latlng(target.h3_cell_id)


class CaptureEventModel(Base):
    __tablename__ = "capture_events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    activity_id: Mapped[str] = mapped_column(String, ForeignKey("activities.id"))
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"))
    h3_cell_id: Mapped[str] = mapped_column(String)
    previous_owner_id: Mapped[str | None] = mapped_column(String)
    new_owner_id: Mapped[str] = mapped_column(String)
    capture_type: Mapped[str] = mapped_column(String)
    capture_score: Mapped[float] = mapped_column(Float)
    points_awarded: Mapped[int] = mapped_column(Integer)
    season_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("seasons.id"))
    capture_mode: Mapped[str] = mapped_column(String(16), default="loop")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class PrivacyZoneModel(Base):
    __tablename__ = "privacy_zones"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"))
    center_lat: Mapped[float] = mapped_column(Float)
    center_lng: Mapped[float] = mapped_column(Float)
    radius_m: Mapped[float] = mapped_column(Float)
    type: Mapped[str] = mapped_column(String)
    public_claims_allowed: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class SeasonModel(Base):
    __tablename__ = "seasons"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String)
    type: Mapped[str] = mapped_column(String)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String, default="active")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class PointEventModel(Base):
    __tablename__ = "point_events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"))
    activity_id: Mapped[str | None] = mapped_column(String, ForeignKey("activities.id"))
    h3_cell_id: Mapped[str | None] = mapped_column(String)
    season_id: Mapped[int] = mapped_column(Integer, ForeignKey("seasons.id"))
    leaderboard_type: Mapped[str] = mapped_column(String)
    source: Mapped[str] = mapped_column(String)
    points: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    metadata_json: Mapped[str | None] = mapped_column(Text)


class LeaderboardEntryModel(Base):
    __tablename__ = "leaderboard_entries"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    season_id: Mapped[int] = mapped_column(Integer, ForeignKey("seasons.id"))
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"))
    leaderboard_type: Mapped[str] = mapped_column(String)
    points_total: Mapped[int] = mapped_column(Integer, default=0)
    capture_points: Mapped[int] = mapped_column(Integer, default=0)
    hold_points: Mapped[int] = mapped_column(Integer, default=0)
    activity_points: Mapped[int] = mapped_column(Integer, default=0)
    cells_captured: Mapped[int] = mapped_column(Integer, default=0)
    cells_taken_over: Mapped[int] = mapped_column(Integer, default=0)
    cells_held_current: Mapped[int] = mapped_column(Integer, default=0)
    distance_m: Mapped[float] = mapped_column(Float, default=0.0)
    activity_count: Mapped[int] = mapped_column(Integer, default=0)
    rank: Mapped[int | None] = mapped_column(Integer)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)


class SeasonAward(Base):
    __tablename__ = "season_awards"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), index=True)
    season_id: Mapped[int] = mapped_column(Integer, ForeignKey("seasons.id"), index=True)
    season_name: Mapped[str] = mapped_column(String)          # snapshot, fixed contract "Month YYYY-MM"
    leaderboard_type: Mapped[str] = mapped_column(String)     # enum: overall | walking | running
    rank: Mapped[int] = mapped_column(Integer)
    tier: Mapped[str] = mapped_column(String)                 # enum: champion | podium | top10
    points_snapshot: Mapped[int] = mapped_column(Integer)     # mirrors LeaderboardEntryModel.points_total (Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    __table_args__ = (UniqueConstraint("user_id", "season_id", "leaderboard_type", name="uq_season_award"),)


ALLOWED_REGION_AWARD_TIERS = frozenset({"champion"})  # v1: champion only; Podium adds "podium" deliberately


class RegionAward(Base):
    __tablename__ = "region_awards"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), index=True)
    period_label: Mapped[str] = mapped_column(String, index=True)   # "YYYY-MM"
    period_start: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    region_code: Mapped[str] = mapped_column(String)
    region_name: Mapped[str] = mapped_column(String)                # snapshot
    rank: Mapped[int] = mapped_column(Integer)
    tier: Mapped[str] = mapped_column(String)
    score_snapshot: Mapped[float] = mapped_column(Float)            # per-capita, rounded to 3 dp
    members_count: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_utc)
    __table_args__ = (UniqueConstraint("user_id", "period_label", name="uq_region_award"),)
