import os

H3_RESOLUTION = 10
DEFAULT_MAP_H3_RESOLUTION = H3_RESOLUTION
MAX_SCORED_CELLS_PER_ACTIVITY = 80
MAX_MAP_CELLS_RETURNED = 500
MAP_BBOX_MAX_DEGREES_AREA = 1.0
CAPTURE_ANTI_CHEAT_MIN = 70
_DEFAULT_JWT_SECRET = "dev-change-me"
JWT_SECRET = os.getenv("JWT_SECRET", _DEFAULT_JWT_SECRET)
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", str(60 * 24 * 30)))
ALLOW_DEV_USER_FALLBACK = os.getenv("ALLOW_DEV_USER_FALLBACK", "false").lower() == "true"
MIN_AREA_M2 = 10_000
MIN_WALK_DURATION_SECONDS = 10 * 60
MIN_RUN_DURATION_SECONDS = 5 * 60
MIN_WALK_DISTANCE_M = 600
MIN_RUN_DISTANCE_M = 800
LOOP_CLOSURE_RADIUS_M = 60
MAX_ALLOWED_GPS_ACCURACY_M = 50


# ---- Dev-only override -----------------------------------------------------
# When the explicit env flag is set, all activity-eligibility minimums
# (duration, distance, anti-cheat threshold, GPS accuracy ceiling, loop-area
# floor) are bypassed so quick on-device smoke-tests don't have to run for
# 5 minutes to capture a cell. Production deploys must NEVER set this.
# Default is off; pure env-gated, no in-code switch.

def dev_no_activity_limits() -> bool:
    return os.getenv("DEV_NO_ACTIVITY_LIMITS", "").lower() in {"1", "true", "yes"}


def is_production() -> bool:
    return os.getenv("ENVIRONMENT", "development").strip().lower() == "production"


def assert_production_safe() -> None:
    """Refuse to boot a production deploy that still has insecure dev
    defaults. Reads the live environment (not the module-level constants) so
    it is independently testable. Raises RuntimeError on the first offence —
    the app must crash on startup rather than serve traffic with a forgeable
    token secret or an auth/anti-cheat bypass left enabled.

    No-op outside production, so dev and the test suite are unaffected.
    """
    if not is_production():
        return
    secret = os.getenv("JWT_SECRET", "")
    if not secret or secret == _DEFAULT_JWT_SECRET:
        raise RuntimeError(
            "JWT_SECRET must be set to a strong, non-default value in production "
            "(it is currently empty or the built-in dev default)."
        )
    if len(secret) < 32:
        raise RuntimeError(
            "JWT_SECRET must be at least 32 characters in production."
        )
    if os.getenv("ALLOW_DEV_USER_FALLBACK", "false").lower() == "true":
        raise RuntimeError(
            "ALLOW_DEV_USER_FALLBACK must be false in production "
            "(it bypasses authentication)."
        )
    if os.getenv("DEV_NO_ACTIVITY_LIMITS", "").lower() in {"1", "true", "yes"}:
        raise RuntimeError(
            "DEV_NO_ACTIVITY_LIMITS must be unset in production "
            "(it bypasses anti-cheat / activity-eligibility limits)."
        )
    if os.getenv("OAUTH_VERIFY_MODE", "stub").lower() == "stub":
        raise RuntimeError(
            "OAUTH_VERIFY_MODE must be 'prod' in production — 'stub' accepts any "
            "forged id_token (stub:<email>:<subject>), letting anyone sign in as "
            "any account. Configure real Apple/Google verification."
        )
