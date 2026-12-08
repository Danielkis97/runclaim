"""Module-level slowapi Limiter so route modules can import it without a
circular dependency on main.py. main.py wires the same instance into
app.state plus the exception handler / middleware.

Rate limits are intentionally lenient — these gate brute-force attacks
and accidental hammering, not legitimate burst traffic. Per-IP keying;
for production behind a CDN we'd switch the key_func to inspect
X-Forwarded-For instead.
"""

from __future__ import annotations

import os

from slowapi import Limiter
from slowapi.util import get_remote_address


def _enabled() -> bool:
    """Lets the pytest harness disable rate limits with one env var so the
    suite can hammer endpoints without bumping into the 5/min budget."""
    return os.getenv("RATE_LIMIT_DISABLED", "").lower() not in {"1", "true", "yes"}


limiter = Limiter(key_func=get_remote_address, default_limits=[], enabled=_enabled())


def user_or_ip_key(request) -> str:
    """Rate-limit key that prefers the authenticated user id (so VPN / IP
    rotation can't bypass per-user contact limits), falling back to the
    client IP for unauthenticated callers."""
    auth = request.headers.get("Authorization", "")
    if auth.startswith("Bearer "):
        try:
            from app.services.auth import decode_access_token
            return f"user:{decode_access_token(auth[7:])}"
        except Exception:
            pass
    return get_remote_address(request)
