# Native Testing

## TL;DR — two presets, one command each

The repo ships two PowerShell scripts that take care of all the
moving parts (apps/mobile/.env, backend bind address, Metro mode):

```powershell
# Desktop / browser
powershell scripts/dev-desktop.ps1
# → backend on http://localhost:8000, app at http://localhost:19006

# iPhone / Expo Go
powershell scripts/dev-mobile.ps1
# → backend on http://<LAN-IP>:8000, tunnel URL printed for Expo Go

# Stop everything either preset started
powershell scripts/dev-stop.ps1
```

PIDs and logs land in `.dev-logs/` (gitignored). Switching presets is
safe — each one stops the previous run and rewrites
`apps/mobile/.env` before starting.

---

## Desktop preset (manual steps if you don't use the script)

The web preview at `http://localhost:19006` covers Auth, Register,
Onboarding, Home, Profile, Settings, Leaderboard, Map (placeholder),
Diagnostics and Post-run summary. It can **not** record activities —
`expo-task-manager` background location isn't available in browsers,
so LiveActivity shows a "native only" banner. The Apple/Google map
SDK isn't available in the browser either, so map screens fall back
to a "open on iOS or Android" card.

For everything that touches the GPS pipeline you need a real iOS or
Android device or an emulator. Below is the shortest path on each.

## You have an iPhone — start here

Expo Go on the App Store is the fastest way to see the new design on a
real screen, including foreground GPS recording.

### What works in Expo Go on iPhone

- Every screen renders with the real native runtime (PACELINE fonts,
  shadows, etc.).
- Foreground GPS recording: start an activity, walk around, points are
  collected, finish it, hit "Analyse territory" — backend runs the
  real pipeline and returns capture / no-capture / invalid.

### What does **not** work in Expo Go

- **Background tracking when the screen is locked.** `expo-task-manager`
  background-location requires a development client (EAS Dev Build),
  not Expo Go.
- Anything that needs a Mapbox subscription (we ditched Mapbox because
  it requires a credit card on file even for the free tier). The
  territory map now uses Apple Maps on iOS and Google Maps on Android
  via `react-native-maps`, both bundled with Expo Go.

### Setup (10 minutes)

1. **PC and iPhone on the same Wi-Fi.**
2. **Backend reachable from the phone.** Find your PC's LAN IP
   (Windows: `ipconfig` → `IPv4 Address`). Then in
   `apps/mobile/.env`:

   ```
   EXPO_PUBLIC_API_BASE_URL=http://YOUR_PC_LAN_IP:8000
   EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN=
   ```

3. **Allow port 8000 through Windows Firewall** (inbound TCP). The
   default backend bind is `127.0.0.1:8000` which **rejects** LAN
   traffic — restart uvicorn binding to `0.0.0.0`:

   ```powershell
   $env:DATABASE_URL = "sqlite:///./runclaim-dev.db"
   $env:JWT_SECRET = "local-dev-secret"
   python -m uvicorn services.api.app.main:app --host 0.0.0.0 --port 8000
   ```

4. **Install Expo Go** from the App Store on the iPhone.

5. **Start Metro:**

   ```powershell
   cd apps\mobile
   npx expo start
   ```

   You'll get a QR code in the terminal.

6. **Scan the QR code with the iPhone Camera app** → it opens in
   Expo Go and downloads the JS bundle. First load takes ~30 s.

7. Register, sign in, click around. For Live tracking: enable location
   permission "Always" or "While using", start a walk, watch the
   points come in.

### Tunnel mode if LAN doesn't work

If your network blocks the iPhone from reaching the PC directly
(corporate Wi-Fi, hotel, etc.), use Expo's tunnel:

```powershell
npx expo start --tunnel
```

It routes the bundle through Expo's relay and works over any
internet. Slower than LAN but bulletproof.

## EAS Dev Build (when you need background tracking)

This is the path for testing the locked-screen tracking, Mapbox
polygons, and any other native module.

You can build for iOS **without a Mac** — EAS Build runs in Expo's
cloud and emits an `.ipa` you sideload.

### What you need

- Expo account (free): https://expo.dev/signup
- Apple ID (free). For 7-day builds you don't need the $99 Developer
  Program; for App Store submission you do.

### Steps

```powershell
cd apps\mobile
npm install -g eas-cli
eas login
eas build:configure
eas build --profile development --platform ios
```

EAS asks for your Apple ID, signs the build with a free provisioning
profile, and gives you a URL when done (~15 min). Open the URL on the
iPhone, install the build, and run `npx expo start --dev-client` to
connect Metro to that native binary.

Background-location, foreground-service notification on Android,
and `@rnmapbox/maps` all work in this build.

## Android emulator (if you have a PC with 8 GB+ RAM free)

If iPhone testing isn't enough, an Android emulator gives full
background tracking control without a physical device.

```powershell
winget install Google.AndroidStudio
```

Then in Android Studio:

1. Tools → SDK Manager → install **Android 14 (API 34)** system
   image with Google APIs.
2. Tools → Device Manager → Create Device → Pixel 6 → API 34.
3. Start the emulator, then from `apps/mobile/`:
   ```powershell
   npx expo run:android
   ```

Mock GPS:

- Click the **...** in the emulator toolbar → Extended Controls →
  Location → Single points or Routes (GPX upload).
- The emulator will inject those positions into the running app, so
  you can replay a real route against the live activity recorder.

## Backend without Docker

The local stack runs on SQLite, no Postgres required:

```powershell
Remove-Item runclaim-dev.db -ErrorAction SilentlyContinue
$env:DATABASE_URL = "sqlite:///./runclaim-dev.db"
python -m alembic upgrade head
python -m uvicorn services.api.app.main:app --host 0.0.0.0 --port 8000
```

If you ever see `OperationalError: no such table: users` in the
uvicorn output, the DB file is missing or empty — rerun the migration
block above.

## Trace replay — covers backend pipeline without any device

For testing the geo / anti-cheat / scoring pipeline without recording
real GPS, the repo ships fixtures and a replay CLI:

```powershell
python -m app.tools.replay_trace fixtures\traces\closed_loop_valid.json
python -m app.tools.generate_beta_report fixtures\traces --manifest fixtures\traces\beta_expected_outcomes.json --output-dir artifacts\beta_runs\reports
python -m app.tools.summarize_beta_runs artifacts\beta_runs\reports
```

That exercises everything the LiveActivityScreen would feed to the
backend, just from a static JSON file. Useful for verifying that a
PR didn't break capture/no-capture logic.
