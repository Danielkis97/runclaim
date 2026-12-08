# Background Tracking

## Architecture

- `backgroundLocationTask.ts`: defines the Expo TaskManager task and stores background GPS points.
- `activitySession.ts`: persists active session metadata and pending background points.
- `activityRecovery.ts`: restores active activities after app reload/reopen.
- `gpsMerge.ts`: sorts, validates, and deduplicates foreground/background GPS points.
- `trackingConfig.ts`: native Expo Location settings.
- `trackingProfiles.ts`: pure tracking profile values.

Backend analysis remains authoritative. Mobile never decides territory, points, anti-cheat, or ownership.

Related beta docs:

- `docs/beta-test-plan.md`
- `docs/trace-replay.md`
- `docs/anti-cheat-calibration.md`

## Foreground vs Background

Foreground tracking uses `Location.watchPositionAsync`. Background tracking uses `Location.startLocationUpdatesAsync` with the task name `runclaim.background-location`.

If background permission is denied, recording continues in foreground mode and the UI warns that tracking may stop when locked/backgrounded.

## Android

Configured permissions:

- `ACCESS_FINE_LOCATION`
- `ACCESS_COARSE_LOCATION`
- `ACCESS_BACKGROUND_LOCATION`
- `FOREGROUND_SERVICE`
- `FOREGROUND_SERVICE_LOCATION`

The background task config includes a foreground service notification:

- title: `RunClaim is recording your activity`
- body: `Tracking distance, pace, and route.`

## iOS

Configured plist values:

- `NSLocationWhenInUseUsageDescription`
- `NSLocationAlwaysAndWhenInUseUsageDescription`
- `UIBackgroundModes: location`

iOS reliable background tracking generally requires a development build and the user granting Always/background location.

## Expo Go Limitation

Expo Go is suitable for foreground fallback testing. Locked-screen/background tracking reliability should be tested with an Expo prebuild/EAS development build because native background location behavior depends on app permissions and platform services.

## Native Build Commands

Option A: local prebuild:

```powershell
cd apps/mobile
npx expo prebuild
```

Option B: EAS development build:

```powershell
cd apps/mobile
eas build --profile development --platform android
eas build --profile development --platform ios
```

These commands are documented for beta validation. They were not executed as part of this automated hardening pass.

## Tracking Profiles

- Battery Saver: 10s / 20m / balanced accuracy
- Balanced: 5s / 10m / high accuracy
- High Accuracy: 2s / 5m / best navigation accuracy

Default: Balanced.

## Recovery

If an activity is active when the app reloads, Home shows:

- Resume activity
- Finish activity
- Discard activity

Finished activities remain local and backend-compatible if the backend is unavailable.

## Manual Real-Device Checklist

Device setup:

- [ ] Android physical device.
- [ ] iOS physical device if available.
- [ ] Development build installed, not Expo Go.
- [ ] `EXPO_PUBLIC_API_BASE_URL` points to backend LAN IP.
- [ ] Android battery optimization warning reviewed; disable optimization if tracking is throttled.
- [ ] Location permission set to Allow all the time / Always where required.

Test 1: Foreground baseline

- Steps: start activity, walk 2 minutes, confirm distance increases, finish, analyze with backend.
- Expected: foreground points recorded; backend accepts payload.
- Observed:
- Pass/fail: [ ]

Test 2: Locked screen

- Steps: start activity, walk 1 minute foreground, lock screen for 3 minutes while walking, unlock, finish, analyze.
- Expected: distance and GPS point count increased while locked.
- Observed:
- Pass/fail: [ ]

Test 3: App switch

- Steps: start activity, switch to music/browser for 3 minutes, return.
- Expected: background points are merged into the active activity.
- Observed:
- Pass/fail: [ ]

Test 4: Pause while backgrounded

- Steps: start activity, pause, lock screen for 2 minutes, unlock, resume.
- Expected: paused time is excluded from moving duration; paused movement is not incorrectly counted in preview.
- Observed:
- Pass/fail: [ ]

Test 5: App reload recovery

- Steps: start activity, simulate reload/reopen, check Home.
- Expected: recovery prompt appears with Resume, Finish, Discard.
- Observed:
- Pass/fail: [ ]

Test 6: Backend unavailable

- Steps: start and finish while backend is off, restart backend, analyze later.
- Expected: finished activity remains saved locally; later analysis succeeds.
- Observed:
- Pass/fail: [ ]

Test 7: Permission denial

- Steps: deny background permission, start activity.
- Expected: foreground-only tracking still works and warning appears.
- Observed:
- Pass/fail: [ ]

## Known Limitations

- AsyncStorage is acceptable for MVP but may need SQLite for long high-frequency traces.
- Expo Go cannot prove production-grade background reliability.
- Pause handling prevents recorder distance updates while paused; platform background updates may still be stored and filtered/merged before payload creation.
