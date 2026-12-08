"""Symmetric encryption for secrets stored at rest (currently Strava OAuth
tokens). The Fernet key is derived deterministically from JWT_SECRET so there
is no separate key to manage — production already guarantees a strong
JWT_SECRET (see config.assert_production_safe). Rotating JWT_SECRET
invalidates stored ciphertext, which means users must re-link Strava; that is
an accepted tradeoff for zero key-management overhead.
"""

from __future__ import annotations

import base64
import hashlib
import logging
import os

from cryptography.fernet import Fernet, InvalidToken

from app.core import config

logger = logging.getLogger(__name__)


def _fernet() -> Fernet:
    secret = os.getenv("JWT_SECRET", config.JWT_SECRET).encode()
    # sha256 → 32 raw bytes → urlsafe base64 = a valid Fernet key.
    key = base64.urlsafe_b64encode(hashlib.sha256(secret).digest())
    return Fernet(key)


def encrypt_token(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode()).decode()


def decrypt_token(ciphertext: str) -> str:
    try:
        return _fernet().decrypt(ciphertext.encode()).decode()
    except (InvalidToken, ValueError):
        # Value was never encrypted (legacy / stub), or was encrypted under a
        # previous JWT_SECRET. Returning it as-is is the safe failure mode — a
        # wrong value just yields a Strava 401/502, never a token leak. We log a
        # generic diagnostic (NEVER the value itself) so a post-rotation incident
        # is traceable.
        logger.warning(
            "decrypt_token: unrecognised ciphertext format; value left as-is. "
            "If a Strava push fails, JWT_SECRET may have been rotated and the user "
            "must re-link Strava."
        )
        return ciphertext
