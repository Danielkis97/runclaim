# Auth

Local email/password auth with bearer tokens, plus optional Apple/Google OAuth.

## Endpoints

- `POST /auth/register` — email + username + password (+ `age_confirmed`); returns a token.
- `POST /auth/login` — returns a token; rejects banned accounts with 403 `account_banned`.
- `POST /auth/oauth/{provider}` — Apple/Google sign-in (`provider` = `apple` | `google`).
- `GET /auth/me` — current user.
- `PATCH /auth/me` — profile update (incl. home `region_code`, see cooldown below).
- `POST /auth/change-password` — verifies the old password, rotates it, and **returns a fresh token**.
- `POST /auth/forgot-password` / `POST /auth/reset-password` — emailed single-use reset token.
- `POST /auth/logout` — **revokes the current session** (see token_version below).
- `POST /auth/me/request-deletion` / `POST /auth/me/confirm-deletion` / `DELETE /auth/me` — GDPR account deletion (cascade cleanup).
- `POST /auth/me/export` — full GDPR data export.

Passwords are hashed with PBKDF2-HMAC-SHA256 (200k iterations, per-user salt) and never stored plaintext. Tokens are custom HMAC-SHA256-signed JWTs keyed on `JWT_SECRET`. Mobile stores the token via `tokenStorage`; a 401 clears it.

## Session revocation (`token_version`)

Each `User` carries a `token_version` integer; every minted JWT embeds it as a `tv` claim, and `get_current_user` / `get_optional_user` reject any token whose `tv` no longer matches the user's current `token_version`. Incrementing `token_version` therefore invalidates **all** outstanding tokens at once. It is bumped by:

- **logout** — revokes the current session.
- **password reset** — revokes every session (the user may be locked out / compromised).
- **password change** — revokes other sessions; the endpoint re-issues a fresh token so the current session keeps working (no lockout).

## Production fail-hard

A startup guard (`config.assert_production_safe`, run via the FastAPI lifespan) refuses to boot when `ENVIRONMENT=production` and any of these is true:

- `JWT_SECRET` is empty, the dev default, or `< 32` characters,
- `ALLOW_DEV_USER_FALLBACK=true` (bypasses auth),
- `DEV_NO_ACTIVITY_LIMITS` is set (bypasses anti-cheat),
- `OAUTH_VERIFY_MODE=stub` (stub accepts a forged `id_token` = account-takeover).

Outside production the guard is a no-op, so dev and the test suite are unaffected. `ALLOW_DEV_USER_FALLBACK=false` by default; set `true` only for explicit local development.

## Rate limits (slowapi)

`register` 10/h · `login` 20/5min · `forgot-password` 5/h · `reset-password` 10/h · `change-password` 10/h (per-user) · `oauth` 20/5min. Per-user limits key on the authenticated user id (so IP rotation can't bypass them), falling back to client IP.

## Home-region change cooldown

`PATCH /auth/me { region_code }` sets the user's home Bundesland (Bundesland Battle allegiance). The first set is free; a later change within **14 days** returns 429 `region_change_cooldown` (with `seconds_remaining` + `next_change_after`). Clearing (empty string) opts out without a cooldown. An invalid region code returns 400 `invalid_region`. The cooldown anchors on `region_code_changed_at` so a clear-then-reset can't bypass it.

## Soft-ban

`POST /moderation/admin/users/{id}/ban` (admin only) is a **soft-ban**: it sets `is_banned` + `banned_at`, bumps `token_version` (revoking the user's sessions), and releases their owned territory cells back to neutral — but **keeps the account row**, so the email/username stays reserved and can't be re-registered. Banned accounts are rejected at login, OAuth login, and `get_current_user` (403 `account_banned`). `POST /moderation/admin/users/{id}/unban` clears the flags (the user simply logs in again).
