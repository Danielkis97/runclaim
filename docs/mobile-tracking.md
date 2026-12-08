# Mobile Tracking

## Architecture

Phase 2 adds an Expo React Native shell under `apps/mobile`.

- Screens own presentation and navigation only.
- `locationService` wraps Expo Location.
- `activityRecorder` owns activity lifecycle and payload building.
- `activityMetrics` calculates local preview metrics.
- `activityStorage` persists finished local activities with AsyncStorage.
- `apiClient` calls the backend analysis API and does not synthesize analysis.
- Authenticated API calls include the bearer token from local token storage.

## Location Permission Flow

Live activity start requests foreground location permission. If denied, the screen shows a permission notice and does not pretend tracking is active.

## Activity Lifecycle

1. Select activity type.
2. Start recorder.
3. Subscribe to Expo location updates.
4. Add GPS points while recording.
5. Pause excludes paused time from moving metrics.
6. Resume continues recording.
7. Finish stops tracking and saves a local activity.

## Local Payload

Finished activities serialize as:

- `type`
- `started_at`
- `ended_at`
- `duration_seconds`
- `moving_duration_seconds`
- `distance_m`
- `avg_speed_kmh`
- `max_speed_kmh`
- `avg_pace_sec_km`
- `pause_ratio`
- `gps_quality_estimate`
- `points[]`

Each point includes lat/lng, timestamp, accuracy, altitude, speed, heading, and provider when available.

## Backend Authority

Mobile metrics are preview-only. The backend recalculates cleaning, anti-cheat, loop detection, H3 conversion, persistent ownership, and scoring.

## LiveTrackMap initial camera

`LiveTrackMap` only ever uses `Location.getLastKnownPositionAsync` for its initial centre — never `getCurrentPositionAsync`. The active lookup competes with the activity recorder's `watchPositionAsync` subscription on some platforms, and was making the runner's first GPS points arrive several seconds late. If there is no cached position the camera stays on `FALLBACK_REGION` until the recorder pushes its first point; the `[points.length]` effect then animates the camera onto the new position. This keeps the recorder's GPS lock undisturbed at activity start.

## Background Tracking

Phase 8 adds Expo TaskManager background tracking. Foreground location uses the selected tracking profile; background updates are stored locally with provider `expo-background-location` and merged into the finished payload.

If background permission is denied, foreground tracking still works and the app warns that locked-screen tracking may stop.

Active sessions are persisted with activity id, status, type, started time, pause intervals, tracking profile, latest activity snapshot, and background points. On app reopen, Home offers Resume, Finish, or Discard.

## Backend Analysis Flow

After finishing a local activity, the summary screen can call authenticated `POST /activities/analyze` through `apiClient.analyzeActivity()`. The backend ignores mobile-supplied user ids and uses the token user. The screen displays only backend-returned analysis status, anti-cheat label, public message, zone area, H3 cell count, capture counts, capture score, instant points, and production preview.

If the backend is unavailable, the activity remains saved locally and the UI shows: `Backend analysis unavailable. Activity remains saved locally.`

## Map Handoff

After successful analysis, the summary screen offers `View Territory Map`. The map screen fetches real cells from `/map/cells` and `/map/summary`. If `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` is missing, it shows a clear placeholder and a list/debug preview of fetched backend cells.

Phase 6 adds Mapbox-ready polygon rendering, map filters, and a cell detail panel. Expo Go requires a fallback unless a native Mapbox development build is installed.

When using Expo Go on a physical phone, set:

```text
EXPO_PUBLIC_API_BASE_URL=http://YOUR_PC_LAN_IP:8000
```

## Known Limitations

- Background tracking is implemented for development builds; Expo Go remains a foreground fallback.
- Expo Go may not reliably continue background location after lock/background. Use an EAS/prebuild development build for real tests.
- Route preview is a placeholder because Mapbox credentials are not configured.
- Local activity storage is device-only; backend analysis requires auth.
- Client GPS filtering is intentionally light; it avoids obvious duplicate, poor-accuracy, and impossible-speed preview segments only.
