from __future__ import annotations

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    username: str = Field(min_length=3, max_length=40)
    password: str = Field(min_length=8)
    # GDPR Art. 8: in Germany the consent of a child requires the holder of
    # parental responsibility below age 16. We do not collect data on minors
    # below that threshold, so the registration form must confirm 16+.
    age_confirmed: bool = False


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class PrivacyDefaults(BaseModel):
    hideStartEnd: bool
    publicRoute: bool
    territoryPublicAnonymized: bool


class UserResponse(BaseModel):
    id: str
    email: str | None
    username: str | None
    display_name: str | None
    movement_level: str | None = None
    privacy_mode: str | None = None
    onboarding_complete: bool = False
    privacy_defaults: PrivacyDefaults | None = None
    tracking_profile: str | None = None
    avatar_url: str | None = None
    anonymous_leaderboard: bool = False
    # Live-position master switch — included so the login/register token
    # response carries the user's choice (otherwise the Settings toggle shows
    # a stale OFF until the next GET /auth/me).
    allow_spectators: bool = False
    gps_retention_days: int | None = None
    weight_kg: float | None = None
    height_cm: int | None = None
    birth_year: int | None = None
    weekly_distance_goal_m: float | None = None
    weekly_run_count_goal: int | None = None
    region_code: str | None = None
    team_color: str | None = None
    team_color_changed_at: str | None = None
    muted_push_categories: str | None = None
    bio: str | None = None
    pinned_activity_id: str | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class UpdateMeRequest(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=64)
    email: EmailStr | None = None
    username: str | None = Field(default=None, min_length=3, max_length=40)
    movement_level: str | None = Field(default=None, max_length=32)
    onboarding_complete: bool | None = None
    privacy_defaults: PrivacyDefaults | None = None
    tracking_profile: str | None = Field(default=None, max_length=32)
    # 512 KiB ceiling — comfortably fits a 256 px JPEG base64-encoded.
    avatar_url: str | None = Field(default=None, max_length=524_288)
    anonymous_leaderboard: bool | None = None
    # Master switch for live-position visibility (spectators + group buddies).
    allow_spectators: bool | None = None
    # Opt-in: show the lifetime stats block to non-friends on the public
    # profile. Self + friends always see stats; default off.
    show_public_stats: bool | None = None
    # Days to keep raw GPS points. None / 0 means "keep until account
    # deletion". Lower bound 7 prevents footguns; upper bound 3650 = ~10y.
    gps_retention_days: int | None = Field(default=None, ge=7, le=3650)
    # Fitness profile — used for calorie / VO2 estimation. All optional;
    # missing values just fall back to rougher defaults.
    weight_kg: float | None = Field(default=None, ge=20.0, le=400.0)
    height_cm: int | None = Field(default=None, ge=80, le=260)
    birth_year: int | None = Field(default=None, ge=1900, le=2025)
    weekly_distance_goal_m: float | None = Field(default=None, ge=0.0, le=1_000_000.0)
    weekly_run_count_goal: int | None = Field(default=None, ge=0, le=50)
    # ISO-3166-2 region code (e.g. "DE-BE"). Used by regional tournaments.
    region_code: str | None = Field(default=None, max_length=6)
    # Team colour pick (orange / teal / violet / yellow). Changing it after
    # the first pick is rate-limited to once per 7 days; see services/teams.py.
    team_color: str | None = Field(default=None, max_length=16)
    # Comma-separated list of push categories the user has opted out of.
    # Empty string clears the mute. See services/push.py:MUTABLE_CATEGORIES.
    muted_push_categories: str | None = Field(default=None, max_length=255)
    # Free-text profile bio (max 280 chars). Empty string clears it.
    bio: str | None = Field(default=None, max_length=280)
    # Activity ID surfaced at the top of the public profile. Empty clears.
    pinned_activity_id: str | None = Field(default=None, max_length=80)


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str = Field(min_length=8, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16, max_length=64)
    new_password: str = Field(min_length=8, max_length=128)


class OAuthLoginRequest(BaseModel):
    id_token: str = Field(min_length=8, max_length=4096)


class ConfirmDeletionRequest(BaseModel):
    token: str = Field(min_length=16, max_length=64)
