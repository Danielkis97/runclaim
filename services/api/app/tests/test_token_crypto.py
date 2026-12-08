from __future__ import annotations

from app.services.token_crypto import decrypt_token, encrypt_token


def test_roundtrip():
    plaintext = "strava-access-abc123"
    ciphertext = encrypt_token(plaintext)
    assert ciphertext != plaintext
    assert decrypt_token(ciphertext) == plaintext


def test_ciphertext_is_not_plaintext_substring():
    plaintext = "supersecrettoken"
    ciphertext = encrypt_token(plaintext)
    assert plaintext not in ciphertext


def test_decrypt_of_plaintext_returns_input():
    # Defensive: a value stored before encryption (or a non-Fernet value)
    # must round-trip unchanged rather than raise.
    assert decrypt_token("not-a-fernet-token") == "not-a-fernet-token"
