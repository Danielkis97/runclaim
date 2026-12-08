# API

## Local Dev

```powershell
docker compose up -d postgres
$env:DATABASE_URL="postgresql+psycopg://runclaim:runclaim@localhost:5432/runclaim"
python -m alembic upgrade head
$env:JWT_SECRET="replace-with-local-secret"
python -m uvicorn services.api.app.main:app --reload --host 0.0.0.0 --port 8000
```

Mobile env:

```text
EXPO_PUBLIC_API_BASE_URL=http://localhost:8000
```

Use `http://YOUR_PC_LAN_IP:8000` on a physical phone.

## GET /health

Response:

```json
{
  "status": "ok",
  "service": "runclaim-api"
}
```

## GET /health/deep

Checks API, database connectivity, DB URL presence, auth secret status, and dev fallback status without exposing secrets.

## Auth

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/oauth/{provider}` (apple | google)
- `GET /auth/me` / `PATCH /auth/me`
- `POST /auth/change-password` — returns a fresh token
- `POST /auth/forgot-password` / `POST /auth/reset-password`
- `POST /auth/logout` — revokes the current session

Register/login return a bearer token. Protected endpoints require `Authorization: Bearer <token>`. Tokens carry a `tv` (token_version) claim; logout / password-reset / password-change bump it to invalidate outstanding tokens. Auth endpoints are slowapi rate-limited, and a production startup guard refuses insecure config (default/short `JWT_SECRET`, dev-bypass flags, stub OAuth). See `docs/auth.md` for the full hardening + soft-ban behaviour.

## POST /activities/analyze

Requires auth. Accepts the mobile `LocalActivity` payload. Mobile-calculated distance, speed, pace, GPS quality, and `user_id` are preview/untrusted values only; the backend uses the authenticated user and recalculates metrics from GPS points.

The endpoint persists backend-calculated activity metrics, GPS points, detected zones, H3 zone cells, and capture events in one request transaction. Database rows are the source of truth for territory ownership.

Request shape:

```json
{
  "id": "local activity id",
  "user_id": "ignored if present",
  "type": "walk",
  "started_at": "2026-01-01T00:00:00Z",
  "ended_at": "2026-01-01T00:10:00Z",
  "duration_seconds": 600,
  "moving_duration_seconds": 600,
  "distance_m": 0,
  "avg_speed_kmh": 0,
  "max_speed_kmh": 0,
  "avg_pace_sec_km": 0,
  "pause_ratio": 0,
  "gps_quality_estimate": 90,
  "points": [
    {
      "lat": 52.5,
      "lng": 13.4,
      "timestamp": "2026-01-01T00:00:00Z",
      "accuracy_m": 8,
      "altitude_m": null,
      "speed_mps": null,
      "heading": null,
      "provider": "expo-location"
    }
  ]
}
```

Response includes:

- `analysis_status`
- backend metrics
- anti-cheat label and public message
- zone validity, area, H3 cell count
- capture counts
- capture score, instant points, production preview
- development debug warnings

Statuses:

- `valid_capture`: eligible activity, valid zone, H3 cells captured.
- `valid_activity_no_capture`: activity is valid but no claimable closed zone was detected.
- `invalid_for_capture`: activity analyzed but not eligible due to anti-cheat, GPS quality, or minimum rules.
- `error`: invalid payload or not enough usable GPS points.

## Persistent Ownership

Phase 4 writes activities, GPS points, detected zones, zone cells, and capture events to the database. `POST /activities/analyze` updates durable H3 ownership inside the request transaction.

Map endpoints:

- `GET /map/cells?bbox=minLng,minLat,maxLng,maxLat`
- `GET /map/cells/{h3_cell_id}`
- `GET /map/summary?bbox=minLng,minLat,maxLng,maxLat`

Leaderboard endpoints:

- `GET /leaderboards/daily`
- `GET /leaderboards/weekly`
- `GET /leaderboards/monthly`
- `GET /leaderboards/walking`
- `GET /leaderboards/running`
- `GET /leaderboards/me`

Regions:

- `GET /regions/leaderboard?period=week|month|all` — regional **efficiency** leaderboard (cells/km, keyed on where the run happened).
- `GET /regions/battle?week=current|last` — **Bundesland Battle**: weekly per-capita competition keyed on each user's **home** Bundesland (`user.region_code`). Computed on-read over an ISO-week window (no cron); `week=last` shifts to the prior week. Ranks Bundesländer by `captures / active_members` (only `neutral` + `takeover` captures, min 3 active members to qualify, size-neutral). Returns `entries`, `champion`, `my_region` (+ `gap_to_first`), `my_region_code`, `my_contribution`, and `my_region_top` (top-5 MVPs, anonymity-respecting). Set your home region via `PATCH /auth/me { region_code }` (14-day change cooldown).

Moderation (admin only, `users.is_admin`):

- `POST /moderation/admin/users/{id}/ban` — soft-ban (keeps the account, revokes sessions, releases territory, blocks login/OAuth + same-email re-registration).
- `POST /moderation/admin/users/{id}/unban` — reverses the soft-ban.

User stats:

- `GET /users/me/stats`

Privacy zones:

- `GET /privacy-zones`
- `POST /privacy-zones`
- `PATCH /privacy-zones/{id}`
- `DELETE /privacy-zones/{id}`

Analyze responses include `leaderboard.weekly_rank_before`, `weekly_rank_after`, `weekly_points_added`, and monthly equivalents.

Map responses include `owner_is_current_user` and `display_owner_label`; private cells do not expose another user's identity.
