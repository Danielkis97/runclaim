# Database

## Local Setup

```powershell
docker compose up -d postgres
$env:DATABASE_URL="postgresql+psycopg://runclaim:runclaim@localhost:5432/runclaim"
python -m alembic upgrade head
```

The Docker service uses PostGIS:

- user: `runclaim`
- password: `runclaim`
- database: `runclaim`
- port: `5432`

## Schema Overview

- `users`: authenticated user records — email, username, password hash, display name, privacy flags, `is_admin`, `is_banned` + `banned_at` (soft-ban), `token_version` (session revocation), `team_color` + `team_color_changed_at`, `region_code` (home Bundesland) + `region_code_changed_at` (14-day change cooldown).
- `strava_links`: per-user Strava OAuth tokens — `access_token` / `refresh_token` are `Text` and stored **Fernet-encrypted at rest** (key derived from `JWT_SECRET`; see `services/token_crypto.py`).
- `activities`: backend-calculated activity metrics and analysis status.
- `gps_points`: raw GPS points accepted from mobile.
- `detected_zones`: polygon JSON, area, perimeter, H3 resolution, capture score.
- `zone_cells`: durable current H3 ownership state.
- `capture_events`: neutral/takeover/refresh/blocked/private events.
- `privacy_zones`: persisted privacy zone definitions.
- `seasons`: daily, weekly, and monthly season windows.
- `point_events`: source of truth for capture, takeover, refresh, hold production, and activity points.
- `leaderboard_entries`: cached aggregates by season/user/leaderboard type.

## Migrations

Migration files live in `alembic/versions`. Current head: **0047**.

```powershell
python -m alembic revision --autogenerate -m "message"
python -m alembic upgrade head
```

Recent migrations: `0043` kudos `UNIQUE(activity_id, user_id)`; `0044` `users.token_version`; `0045` widen `strava_links.access_token`/`refresh_token` to `Text` (encrypted ciphertext); `0046` `users.is_banned` + `banned_at`; `0047` `users.region_code_changed_at`.

## Notes

Tests use SQLite fallback for speed and isolation. SQLite tests do not fully cover Postgres/PostGIS behavior. Production/local API runs should use Postgres/PostGIS.

Optional integration smoke:

```powershell
docker compose up -d postgres
$env:DATABASE_URL="postgresql+psycopg://runclaim:runclaim@localhost:5432/runclaim"
python -m pytest -m integration
```

Phase 4 stores zone polygons as JSON text for portability. Migrating to native PostGIS geometry/geography columns and adding PostGIS spatial indexes is a later hardening task.

Indexes to add before larger beta traffic:

- `activities.user_id`
- `activities.season_id` if seasons are introduced
- `capture_events.created_at`
- `capture_events.season_id` if seasons are introduced
- `zone_cells.owner_user_id`

Phase 7 adds unique email/username indexes and keeps `dev-user` as explicit development fallback only when `ALLOW_DEV_USER_FALLBACK=true`.
