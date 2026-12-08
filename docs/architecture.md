# RunClaim Architecture

## Stack

- Mobile: Expo React Native + TypeScript + Mapbox
- Backend: FastAPI + Python
- DB: PostgreSQL + PostGIS
- Territory grid: H3
- Worker: Redis/RQ or Celery
- Auth: local JWT-style bearer tokens for MVP

## Authority

The client records activity data and displays previews. The backend authenticates users, cleans GPS data, validates anti-cheat signals, detects zones, converts to H3, persists ownership, awards points, enforces privacy-safe outputs, and exposes map data.

## Data Model

- User
- PrivacyZone
- Activity
- GpsPoint
- SensorSample
- DetectedZone
- ZoneCell
- CaptureEvent
- Bonus
- LeaderboardEntry
- Season
- AdminFlag

## Phase 1.1 Core Modules

- `route_cleaning.py`: sorts points, removes duplicates/outliers, computes distance, speed, pause ratio, and GPS quality.
- `anti_cheat.py`: scores GPS quality, speed, teleport, repeated outlier, sensor, and device-risk signals.
- `loop_detection.py`: detects closed loops and self-intersection polygons, rejects tiny/open/degenerate routes.
- `h3_service.py`: converts valid polygons to H3 cells.
- `scoring.py`: capture score, bonus cap, and production decay.
- `ownership.py`: legacy pure simulation used by core unit tests.
- `privacy.py`: placeholder helper for marking H3 cells inside privacy zones.

## API Boundary

The mobile client sends a finished local activity payload to `POST /activities/analyze`. The backend maps payload GPS points into domain objects and runs the existing geo/capture pipeline.

Client responsibilities:

- record GPS points
- show live preview metrics
- persist finished local activity
- send payload to backend
- display backend analysis

Server responsibilities:

- validate request shape
- recalculate route metrics
- anti-cheat scoring
- loop and polygon detection
- H3 conversion
- persistent ownership updates
- final scoring

## Phase 4 Persistent Ownership

Phase 4 moves ownership state into durable tables through SQLAlchemy repositories:

- `activity_repository.py`
- `zone_cell_repository.py`
- `capture_event_repository.py`
- `privacy_repository.py`

`persistent_ownership.py` applies neutral, refresh, protected-blocked, vulnerable takeover, decayed takeover, and private-cell rules against persisted `zone_cells`.

Map API reads persisted cells and recalculates effective status from timestamps. The database is now the source of truth for territory ownership.

## Phase 5 Preparation

Persisted activity and capture data is sufficient for leaderboard aggregation:

- `activities.user_id`
- `activities.distance_m`
- `activities.duration_seconds`
- `activities.analysis_status`
- `activities.is_valid_for_capture`
- `activities.anti_cheat_score`
- `capture_events.capture_type`
- `capture_events.points_awarded`
- `capture_events.created_at`
- `zone_cells.owner_user_id`
- `zone_cells.captured_at`
- `zone_cells.base_value`
- `zone_cells.current_multiplier`

Phase 5 adds seasons, point events, leaderboard entries, lazy hold production, and user stats endpoints. Point events are the source of truth for game points; leaderboard entries are cached aggregates rebuilt from point events.

## Phase 6 Mobile Map Rendering

The mobile map fetches authoritative H3 cells from `/map/cells` using viewport bboxes. Backend state remains authoritative; mobile only renders polygons and applies client-side filters.

Mapbox rendering is conditional because Expo Go lacks the native `@rnmapbox/maps` module. EAS/prebuild is required for real polygons. Missing token/native module falls back to a real backend cell list, never synthetic cells.

## Phase 7 Auth And Privacy

Mobile stores a bearer token and attaches it to backend API calls. `POST /activities/analyze`, `/users/me/stats`, `/leaderboards/me`, and `/privacy-zones` use the authenticated backend user; mobile-supplied `user_id` is ignored.

Map endpoints are public-safe: they return H3 cell boundaries, effective status, `owner_is_current_user`, and display labels, but no raw GPS route geometry, emails, or other users' privacy-zone locations.

## Phase 8 Tracking Reliability

Mobile tracking now has a persistence layer around active activity sessions. Foreground GPS points and Expo TaskManager background points are merged by timestamp/coordinates before final payload creation. Recovery checks local session state on Home focus and prompts the user to resume, finish, or discard.

Backend analysis remains authoritative. The client still computes only preview metrics and payload hygiene.
