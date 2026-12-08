# Map API

## GET /map/cells

Query:

```text
/map/cells?bbox=minLng,minLat,maxLng,maxLat
```

Returns persisted H3 cells whose centers fall inside the bbox. Boundary coordinates are returned as `[lng, lat]` pairs for frontend rendering.

Validation:

- bbox must contain exactly four numeric values.
- order is `minLng,minLat,maxLng,maxLat`.
- min values must be less than max values.
- coordinates must be in normal longitude/latitude ranges.
- overly large bboxes are rejected.
- response size is capped by `MAX_MAP_CELLS_RETURNED`.

```json
{
  "cells": [
    {
      "h3_cell_id": "8a...",
      "owner_user_id": "user-id-or-null",
      "owner_is_current_user": true,
      "display_owner_label": "You",
      "status": "protected",
      "captured_at": "2026-01-01T00:00:00Z",
      "protected_until": "2026-01-01T12:00:00Z",
      "current_multiplier": 1.0,
      "base_value": 1.0,
      "points_per_hour": 1.0,
      "lifetime_owner_count": 1,
      "privacy_status": null,
      "boundary": [[13.4, 52.5]],
      "center": { "lat": 52.5, "lng": 13.4 }
    }
  ]
}
```

## GET /map/cells/{h3_cell_id}

Returns one persisted cell detail or `404`.

## GET /map/summary

Query:

```text
/map/summary?bbox=minLng,minLat,maxLng,maxLat
```

Returns total, own, protected, vulnerable, decayed, and private cell counts.

## Simplification

Phase 4 bbox filtering uses H3 cell center filtering, not PostGIS polygon intersection. The endpoint does not expose exact activity route geometry.

Mobile rendering uses `boundary` as `[lng, lat]` polygon coordinates. The client should apply filters and styles locally after fetching authoritative backend state.

Empty response:

```json
{ "cells": [] }
```

Statuses:

- `protected`: captured and still within protection window.
- `vulnerable`: protection expired, not yet fully decayed.
- `decayed`: older than 96 hours.
- `private`: privacy metadata applies.
- `neutral`: no owner.

Privacy behavior is conservative. Private cells are returned as private/anonymized for other users, and map endpoints never return exact GPS route geometry, emails, or privacy-zone centers.
