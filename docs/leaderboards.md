# Leaderboards

## Seasons

The backend creates current seasons on demand:

- daily: UTC calendar day
- weekly: Monday-start UTC week
- monthly: UTC calendar month

Authenticated endpoints use the bearer token user. `dev-user` is only available when `ALLOW_DEV_USER_FALLBACK=true` is explicitly enabled for local development.

## Point Sources

- capture: neutral cell capture
- takeover: enemy vulnerable/decayed cell capture
- refresh: own-cell refresh
- hold_production: lazy production from owned cells
- activity: small valid no-capture activity points

Capture point defaults:

- neutral: 10 points per cell
- takeover: 15 points per cell
- refresh: 2 points per cell
- protected blocked: 0
- private: 0

Capture quality is clamped from `0.75` to `1.25`, so huge zones cannot explode leaderboard points.

## Hold Production

Owned cells produce:

```text
base_value * age_multiplier
```

per hour. Production uses the same decay function as map/scoring:

- 0-12h: 1.00
- 12-96h: linear 0.80 to 0.60
- 96h+: 0.60

Production is lazy. It is awarded when leaderboard or stats endpoints request it. `zone_cells.last_scored_at` prevents double counting.

## Data Model

`point_events` are the source of truth. `leaderboard_entries` are cached aggregates by season and leaderboard type.

Leaderboard types:

- overall
- walking: walk, power_walk
- running: jog, run

## Endpoints

- `GET /leaderboards/daily`
- `GET /leaderboards/weekly`
- `GET /leaderboards/monthly`
- `GET /leaderboards/walking`
- `GET /leaderboards/running`
- `GET /leaderboards/me`
- `GET /users/me/stats`

## Idempotency

Duplicate activity ids do not create duplicate point events. The current implementation returns an analyzed response with a development warning and no extra points.

## Limitations

- No team or nearby leaderboards.
- No bonus system.
- Leaderboard entries are rebuilt for touched users, not by a background aggregation worker.
