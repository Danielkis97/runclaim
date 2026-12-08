# RunClaim

> 🚧 **Prototype – work in progress.** RunClaim is under active development. I build this as a side project; features are incomplete, things break and change often. Feedback welcome.

Territory-capture fitness app. You run a closed loop, the polygon inside is yours — until it decays and someone takes it back. No pay-to-win.

```
GPS → backend validation → loop detection → H3 cells → persistent ownership → leaderboards
```

---

## Features

### Recording & tracking
- Live GPS recording with foreground + background modes (Expo TaskManager, Android foreground service, iOS `UIBackgroundModes: location`)
- Three tracking quality profiles (Battery Saver / Balanced / High Accuracy)
- Activity recovery prompt after app reload
- Fake-GPS dev mode (~250 m square loop) for in-house testing
- Pause / resume with accurate moving-time accounting
- Pre-run workout picker (intervals / tempo / easy)

### Territory game
- H3-cell capture from closed loops (geodesic area, claim-integrity score)
- Three modes side by side, runs count for **all three**:
  - **Solo** — your personal capture / km
  - **Team** — pick one of 4 colours at onboarding (orange / teal / violet / yellow), 1-week cooldown to switch
  - **Bundesland / Region** — a **fixed home Bundesland** (picked at onboarding, 14-day change cooldown); runs are also auto-tagged from their GPS first-point against an ISO-3166-2 bbox table (used by the efficiency leaderboard)
- Hex-grid overlay (world-anchored, sticky on pan/zoom; hidden in a ~1-hex moat around captured cells so the JS axis-aligned grid never clashes with H3's per-icosahedron-face rotation)
- Territory map view modes: ALL / TEAM / BUNDESLAND (cells re-tinted by owner's team or region)
- Status decay: protected → vulnerable → decayed over 12 / 96 hours
- Hold-production points scored lazily and idempotently
- Anti-cheat scorer with calibration loop (see `docs/anti-cheat-calibration.md`)
- Privacy zones (cells inside opt out from public ownership; creating/updating a zone **retroactively** hides pre-existing cells inside it)

### Social
- Friend requests, accepts, decline, unfriend (add by exact username — no friend-discovery/"people you may know" by design, to avoid user enumeration)
- Kudos (👏 with one-shot push to the owner) — kudos + emoji reactions are the feedback channel; no free-text comments and no content feed by design (moderation-free)
- Friend's route **rerun**: tap ▶ Rerun on a friend's activity (if they opted into `publicRoute`), live map shows the original route as a dashed ghost line, post-summary shows your time vs theirs
- Public profile pages (`/users/{id}/profile`) with lifetime stats + recent activities. Profile visibility is gated by friendship / `public_profile`; the **lifetime stats block is a separate opt-in** (`show_public_stats`, default off) — self + accepted friends always see it, strangers only when the owner enables it in Edit Profile → Datenschutz
- Profile **bio** (280 char) + pinned activity
- **Reaction emojis** — react to a friend's runs with 👏 / 💪 / 🔥 / 🤯 / ⚡ from their **profile** (tap toggles clap, long-press opens picker); one reaction per (activity, user), DB-enforced
- Activity share-as-image (route polyline, no photos) — off-screen `react-native-view-shot` + system share sheet
- **Live spectator mode** — request + accept handshake, **server-enforced opt-in master switch** (`allow_spectators`, default off) gating all real-time GPS visibility (spectators AND group buddy-view), 60 s position TTL, 5 s spectator poll, 10 s runner publish. Blocking a user instantly revokes their live access (and any accepted spectate grant); a 24 h cooldown + per-user rate limits curb friend/spectate request floods. Either side can revoke
- **Group runs** — 8-char invite-code lobby, members see each other live on the map, auto-finish when last member leaves. Joint-capture-credit: co-members near a captured cell within ±60 s get a stats credit (ownership stays single-owner; no point inflation)
- **Block + Report** — bilateral block (no kudos / comments / spectator request between blocked pair); structured user reports with reason whitelist feed the admin queue
- **Activity tags** — per-user, case-insensitive labels for runs (e.g. "Tempo", "Marathon-prep"); per-user dictionary endpoint for autocomplete

### Competition
- Leaderboards: daily / weekly / monthly / walking / running, global + friends scope
- Team leaderboard with cells/km efficiency metric (rewards strategy, not just brute km)
- Regional **efficiency** leaderboard (cells/km, keyed on where the run happened)
- **Bundesland Battle** — weekly per-capita team competition for your **home** Bundesland: your captures feed your fixed home Bundesland, ranked by captures-per-active-member (min 3 to qualify, **size-neutral** so small Bundesländer can win); `GET /regions/battle` (current / last week, computed **on-read** — no cron) returns your region's rank, your contribution, and your Bundesland's top-5 MVPs (anonymity-respecting). Mobile picker + battle screen + onboarding step. 14-day home-region change cooldown (anti-bandwagon)
- Weekly team challenges, targets scale with team member count; one-shot push when a team crosses the line
- **User-created challenges** — pick a metric (distance / captures / activities / streak-days), target, date window, invite friends. Per-member leaderboard with completed flag.
- **28 achievements** across 8 categories (distance / streak / capture / touch / team / region / group / general), with horizontal filter chips, per-badge progress bar ("3.2 / 5 km"), and "nearly there" sort
- **Cinematic unlock modal** — full-bleed celebration (radial glow + sparkles + 60-piece confetti + animated pulse-ring around a tier-coloured hex badge with the milestone number inside). Tap any unlocked badge in the achievements list to replay
- **Nemesis / Rivals** — a ranked head-to-head view of the runners you fight over turf with, computed from capture history. Your top antagonist is surfaced as your **Nemesis**; tap any rival for the head-to-head breakdown and a **Zurückerobern** flow that jumps to the map highlighting the cells they took from you and still hold. Reached from a `RIVALS` card in the Leaderboard area. Read-only, no new scoring
- **Trophy room / Hall of Fame** — aggregate achievements + lifetime milestones (5K/10K/half/marathon, 100km/500km/1000km/5000km) + team-challenge wins + user-challenge P1 finishes
- **Walk-Capture (touch mode)** — claim cells by physically walking through them (30 s dwell OR 50 m path), 0.5× score, 6 h protection, 6 h cooldown on re-claiming own cells. Loop stays the strongest mode

### Voice & coaching
- TTS announcements (de-DE / en-US) at start, every km, pause / resume, finish
- Interval-training workouts with phase transitions announced live ("Schnell. Push." → "Locker. Durchatmen.")

### Integrations
- Strava sync (stub mode default — `STRAVA_VERIFY_MODE=stub` accepts `stub:<athlete_id>`; production OAuth wired for when developer creds are added). **Access/refresh tokens are encrypted at rest** (Fernet, key derived from `JWT_SECRET`)
- Apple / Google sign-in (stub mode default, JWKS + Google tokeninfo verification ready for production keys). The production startup guard **refuses `OAUTH_VERIFY_MODE=stub`** (stub accepts a forged `id_token` = account-takeover)

### Stats & personal records
- 12-week trailing distance bar chart
- Weekday heatmap (when do you actually run?)
- PRs: longest run, fastest pace, best capture-week, group co-captures
- **Lifetime stats dashboard** — totals (km / hours / activities / captures), year-by-year bar chart, longest run, fastest pace, most-active year
- **Streak insurance** — one grace day per calendar month auto-bridges a missing day so the streak survives one bad week; auto-consumed, no manual toggle
- **Year-in-Review** recap with totals, headlines and a shareable image
- **Calendar history grid** — month-by-month view with per-day run indicators

### Routes & export
- **Saved routes library** — save any activity as a planned route, replay later with a dashed ghost overlay on the live track
- **GPX 1.1 export** of any owned activity, shared via the system share sheet (Garmin Connect / Komoot / manual Strava upload)
- **Privacy zones** — full CRUD; activities inside don't broadcast cell captures

### Onboarding & help
- 7-slide swipe-tour tutorial (Loop / Walk / Touch / Capture / Friends / Teams / Groups) in DE + EN with inline SVG glyphs and `useT()` i18n hook

### Notifications
- Expo Push fan-out with per-user device tokens
- **Per-category opt-out** (achievement / kudos / territory_attack / goal_completed / streak_reminder / goal_reminder / plan_reminder / friend & spectator)
- **In-app inbox** (`notification_log` mirror) with category-coloured rows, mark-one-read + mark-all-read, unread badge on Home
- **Push merge** — multiple unread kudos / achievement pushes within 5 min collapse into one inbox row with "(xN)" suffix
- **Server-driven reminders** (POST `/internal/run-reminders`, cron'd every 30 min): evening streak reminder, Sunday goal-reminder, morning workout-plan reminder. Idempotent per-user-per-day via `notification_log`.
- Push quiet-hours window

### Planning & data
- **Weekly workout planner** — schedule one workout per day (easy / tempo / intervals / long / rest / race), distance + pace targets, free-text note. Auto-completes when an activity is logged on the same day.
- **GPX 1.1 + TCX 2 export** per activity; **bulk-export ZIP** of all owned activities.
- **GPX / TCX import** — paste content from Strava / Garmin / Komoot, server runs the full analyze pipeline.
- **Per-km splits** with relative pace-zone (1-5) colouring + fastest-split star.
- **Activity search** — tag / type / distance / date filters with saved presets.

### Privacy & GDPR
- Per-user retention setting for raw GPS (7–3650 days)
- Anonymous-leaderboard mode (your username replaced with `runner-{hash}`)
- Cloud-Sync toggle: when off, finished activities stay only on the device
- Full GDPR data export (`POST /auth/me/export`) and account deletion with cascade cleanup
- Privacy policy + Art. 30 records of processing under `docs/gdpr/`
- **Location-exposure hardening** — map endpoints require auth (no anonymous city-wide scraping); `territoryPublicAnonymized` strips owner id / team / region / capture-times from your cells for strangers; `hideStartEnd` trims the first/last 500 m off shared public routes (your own GPX/TCX export stays complete); shared routes show the `runner-xxxx` alias for anonymous users

### Moderation & operations
- JWT auth (local email + password) — **session revocation** via a per-user `token_version` claim: logout, password reset, and password change all invalidate outstanding tokens (change-password re-issues a fresh one, no lockout). **Production fail-hard** startup guard refuses a default/short (`<32` char) `JWT_SECRET`, the dev-bypass flags (`ALLOW_DEV_USER_FALLBACK`, `DEV_NO_ACTIVITY_LIMITS`), or stub OAuth when `ENVIRONMENT=production`
- **slowapi rate limits** on auth (10/h register, 20/5min login, 5/h forgot-password, 10/h reset-password, 10/h change-password (per-user), 20/5min oauth) and abuse-prone endpoints (10/h report, 10/h beta-feedback)
- **Admin role** (`users.is_admin`) gates `/moderation/admin/*` — report queue with status workflow + a true **soft-ban**: sets `is_banned` (keeps the account so the email can't be re-registered), revokes the user's sessions, releases their territory cells, and blocks login / OAuth; reversible via `POST /moderation/admin/users/{id}/unban`. `python -m app.tools.grant_admin` CLI to promote
- **Mobile admin dashboard** — report queue with filter chips (Offen / Bearbeitet / Verworfen / Alle), per-row "Bearbeitet / Verworfen / Bannen" buttons
- **Sentry** error tracking, opt-in via `SENTRY_DSN`
- **In-app changelog modal** on version bump + **shake-to-report** beta-feedback FAB (visible only in diagnostics mode)
- Password reset (email service stub: console output in dev, SMTP slot scaffolded)
- Age-gate (Art. 8 GDPR, German child-consent age 16+)
- Diagnostic mode with privacy-safe trace export, replay CLI, beta report tools
- **Dev-only flag** `DEV_NO_ACTIVITY_LIMITS=1` to bypass all capture minimums (duration / distance / anti-cheat / integrity / area) for on-device smoke tests. Off by default; production deploys must never set it.
- Production deploy recipe (nginx + uvicorn + Postgres + Let's Encrypt + reminder cron) in `docs/deploy.md`

---

## Roadmap

### Shipped (recent → older)
- **Weekly Season Recap + Push** — a Monday cron (`/internal/run-weekly-recap`) pushes each *active* user their just-closed week (leaderboard rank · captures · distance · Bundesland-Battle result · streak — streak anchored to the week's end), deep-linking to a Weekly Recap screen that opens the exact pushed week. On-read (no new table); exactly-once via the `uq_notification_log_dedup` index; `GET /stats/weekly-recap?week=current|last|YYYY-Www`; opt-out via the `weekly_recap` category.
- **Bundesland Battle (region-vs-region)** — weekly per-capita Bundesland competition: your captures feed your fixed home Bundesland (14-day change cooldown, anti-bandwagon); ranked by captures-per-active-member (min 3 to qualify, size-neutral so small Bundesländer can win); `GET /regions/battle` (current/last week, computed on-read — no cron) returns your region's rank, your contribution, and your Bundesland's top-5 MVPs (anonymity-respecting). Migration 0047; mobile picker + battle screen + onboarding step.
- **Hardening + correctness sweep** — admin ban is now a true **soft-ban** (keeps account, revokes sessions, releases territory, blocks same-email re-registration; +unban); `pinned_activity_id` ownership check (IDOR); challenge member list hidden from non-members; group start/finish creator-only; hold-production capped at 24 h (points-inflation); blocked users hidden from each other in group lists; GroupLobby stops polling once finished; season-scoped leaderboard cell counts; **mobile run-accuracy** — paused time no longer inflates moving-time across crash-recovery / finish-merge, and an in-progress run is no longer discarded on a type-param change; **OAuth-stub-in-prod** startup block; Strava token columns widened to `Text` (migration 0045) for the encrypted ciphertext.
- **Account/session hardening (Phase 3)** — production fail-hard on insecure dev config; token_version revocation (logout / password reset / password change invalidate outstanding JWTs; change-password re-issues a token); rate limits on reset/change-password/oauth; Strava OAuth tokens encrypted at rest (Fernet, key derived from JWT_SECRET).
- **Social-minimization Phase 2** — cut friend discovery (`/friends/suggestions`); froze the friends activity feed (FriendsScreen is friend-management only); re-homed kudos/reactions onto friend profiles with a `UNIQUE(activity,user)` constraint (migration 0043) making the reaction read deterministic. Profile is now the single social-interaction surface.
- **Social-minimization Phase 1** — cut activity comments + photos (removes the text/image moderation + storage burden; keeps the product a privacy-first territory game, not a social network). Kudos/emoji reactions remain the feedback channel; avatars + route share-card stay. Migrations 0041/0042.
- **Hide where you live** (privacy Spec 2/3) — map auth + `territoryPublicAnonymized` de-profiling + `hideStartEnd` public-route trim + public-route username anonymity + retroactive privacy-zone sweep. No migration.
- **Block integrity + consent-gated live location** (privacy Spec 1/3) — block now severs live-GPS + group co-view in both directions and cascade-revokes accepted spectate grants; `allow_spectators` master switch enforced server-side (publish no-op + read gate), **default off / opt-in** (migration 0040); 24 h decline cooldown + per-user (user-id-keyed) rate limits on friend/spectate requests; dead client-only toggle wired to the server
- **Nemesis / Rivals** — head-to-head rivalry view (`/rivals` + `/rivals/{id}`) over existing `capture_events`; nemesis card, ranked rivals, reclaim-target map highlight. No migration.
- **Public-stats opt-in** — `show_public_stats` toggle (default off) gates the lifetime stats block for strangers on public profiles; friends/self always see it. Migration 0039.
- **Post-run achievement cinematic** — analyze response now carries the locked→unlocked badge diff (`unlocked_achievements`); PostActivity auto-fires the AchievementUnlockModal per new badge
- **Paceline design pass** — AchievementUnlockModal cinematic + tap-to-replay; live-tracking grid moat around H3 captures + LiveTrackMap GPS race fix (drop racing `getCurrentPositionAsync`)
- **Pack 5 — Planning / comms** — Planner weekly progress strip + Today chip, SavedRoutes thumbnails + filter chips, Inbox filter rail + merge-count label, standalone SplitsScreen
- **Pack 4 — Progress screens** — Achievements row layout, Trophy hero + 2×2 milestones, Lifetime peak label, Calendar 4-tier heatmap + LONG label, Recap cinematic card
- **Pack 3 — Map + live social** — TerritoryMap explicit back-overlay + cell-detail frosted sheet, Spectator cheer + push-pace buttons, GroupLobby invite-code radial glow
- **Pack 2 — Active flow** — Home hero card + mini territory map + activity-type tile row, LiveActivity loop-close ring + hold-to-stop, PostActivity branches on `analysis_status` (PaceLoop vs PaceOpen)
- **Pack 1 — Paceline DS foundation** — PaceTabBar, Avatar, Sparkline, PaceChevron, HeroCard + `RADII.icon` / `RADII.chip` tokens
- **Profile social-wall** — gear → Settings, EditProfile split, shared `RouteThumb` / `StatCell` / `QuickAction` primitives, BetaFeedback keyboard fix
- Streak-Insurance (1 grace day/month) + Trophy-Room + Reaction emojis + Lifetime-Stats dashboard
- Weekly workout-planner + GPX/TCX import + Pace-zone splits + User-custom challenges
- Streak/Wochenziel reminders + TCX export + Changelog modal + Beta-feedback FAB + Activity search
- README + Roadmap refresh + Sentry error-tracking opt-in + Achievement progress display + Mobile admin dashboard
- Activity-Tags + slowapi rate-limiting + Push merge (5 min window) + Admin role + grant_admin CLI
- Privacy-Zone CRUD + Profile bio/pinned + Block + Report + Saved-Routes library
- GPX 1.1 export + Calendar history grid + Friend-Discovery + In-app Notification-Center
- Year-in-Review recap + Per-category notification preferences + production deploy recipe (`docs/deploy.md`)
- Joint-capture-credit + achievements expansion (13 → 28 badges + categories) + 7-slide tutorial swipe-tour
- Touch-capture / Walk-Capture mode (claim cells by walking through)
- Group runs (lobby + invite code + live shared map + co-member position visibility)
- Live spectator mode (request + accept + 60 s position TTL + 5 s spectator poll)
- Comments + friend-route rerun + interval workouts
- Voice TTS cues + team-challenge completion push + achievements screen
- Team challenges + personal stats deep-dive
- Bug-fix pack (share-card polyline, hex-grid drift, territory chips, refresh viewport) + cloud-sync toggle + Solo/Team/Bundesland mode
- Friend profiles + activity photo + share-as-image + Strava stub + regional tournaments
- Quality-of-life pack (map-style toggle, heatmap render, splits, kudos + feed, tutorial, weekly summary, units, language, quiet hours)
- Paceline design system, calorie + VO2 + records + splits + heatmap
- Privacy policy + records of processing scaffolding, forgot-password flow, OAuth stub-mode wiring
- GDPR data export, retention windows, anonymous leaderboard, account deletion

### Next up (planned)
- Backend migrations 0039–0042 for the Paceline pass (`Lifetime.best_capture_week`, `Recap.streak_peak_days` / `team_finish_rank`, `saved_routes.polyline_json` / `cells_captured` / `pinned`, `notification_log.merge_count`)
- Auto-fire the AchievementUnlockModal from PostActivity when an analysis grants newly-unlocked badges (today's wiring only covers tap-to-replay)
- `FriendsScreen` → `FeedScreen` + `FriendsListScreen` split with inline pill reactions and mini hex-map per card
- Real Strava production OAuth (currently stub)
- Real Apple / Google OAuth client IDs (currently stub)
- Production SMTP for password-reset emails (currently console)
- EAS dev-build background-tracking validation across iOS / Android variants
- Closed-beta on real devices via TestFlight + Play Internal Track

### Later
- Real region polygons (currently bbox lookup for German Bundesländer + neighbour countries)
- Smartwatch native companion apps
- Native bg-tracking validation under EAS dev build (currently scaffolded, foreground tested)
- iOS / Android store-submission polish

---

## Local development

### One-command dev scripts (Windows / PowerShell)

The fastest way to bring up the full stack. These wrap the manual steps below — they write `apps/mobile/.env`, migrate the SQLite dev DB, start the backend + Expo in the background, and log to `.dev-logs/`. Run from the repo root:

```powershell
# Web / desktop: backend on http://localhost:8000 + Expo Web on http://localhost:19006
powershell scripts/dev-desktop.ps1

# Phone (Expo Go): backend on 0.0.0.0:8000 (LAN-reachable) + Expo tunnel.
# The LAN IP is auto-detected; override it if the wrong adapter is picked:
powershell scripts/dev-mobile.ps1 -LanIp 192.168.1.50

# Stop the backend + Expo started by either script
powershell scripts/dev-stop.ps1
```

Both dev scripts use SQLite (`runclaim-dev.db`) and a throwaway local `JWT_SECRET`, and set `DEV_NO_ACTIVITY_LIMITS=1` so on-device smoke tests can capture a cell without a full 5-minute run (never set in production — the startup guard rejects it). The manual steps below do the same setup with finer-grained control.

### Backend tests

```powershell
python -m pip install -e .
python -m pytest --ignore=services/api/app/tests/test_postgres_integration.py
```

Optional Postgres integration smoke:

```powershell
docker compose up -d postgres
$env:DATABASE_URL = "postgresql+psycopg://runclaim:runclaim@localhost:5432/runclaim"
python -m pytest -m integration
```

### Backend API server

```powershell
docker compose up -d postgres
$env:DATABASE_URL = "postgresql+psycopg://runclaim:runclaim@localhost:5432/runclaim"
python -m alembic upgrade head
$env:JWT_SECRET = "replace-with-local-secret"
python -m uvicorn services.api.app.main:app --reload --host 0.0.0.0 --port 8000
```

Lightweight alternative — SQLite (no Docker required):

```powershell
$env:DATABASE_URL = "sqlite:///./runclaim-dev.db"
$env:JWT_SECRET = "local-dev-secret-do-not-commit"
python -m alembic upgrade head
python -m uvicorn services.api.app.main:app --reload --host 127.0.0.1 --port 8000
```

### Mobile app

```powershell
cd apps/mobile
npm.cmd install --strict-ssl=false
Copy-Item .env.example .env
npm.cmd start -- --localhost --port 8082
```

If Expo startup hits the local registry TLS issue:

```powershell
cmd /c "set NODE_TLS_REJECT_UNAUTHORIZED=0&& npm.cmd start -- --localhost --port 8082"
```

Mobile tests + typecheck:

```powershell
cd apps/mobile
npm.cmd test
npm.cmd run typecheck
```

### iPhone via Expo Go + ngrok

`scripts/dev-proxy.py` multiplexes the API (8000) and Metro (8081) onto a single port (8090) so a free-tier ngrok tunnel can serve both. See `docs/native-testing.md` for the full walkthrough.

### Web target (no phone)

```powershell
cd apps/mobile
npx expo install react-native-web @expo/metro-runtime react-dom
npx expo start --web --port 19006
```

Live recording + native map polygons stay native-only on web. Full walkthrough in `docs/web-tutorial.md`.

---

## Environment

`apps/mobile/.env`:

- `EXPO_PUBLIC_API_BASE_URL` — backend URL (`http://localhost:8000` for LAN, ngrok URL for phone)
- `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` — optional; the territory map uses `react-native-maps` (Apple / Google native maps) so this is no longer required

Backend env:

- `JWT_SECRET` — token signing secret
- `DATABASE_URL` — Postgres or SQLite URL
- `ALLOW_DEV_USER_FALLBACK` — opt-in dev-only `dev-user` fallback (default off)
- `OAUTH_VERIFY_MODE` — `stub` (default) or `prod`. Prod requires `APPLE_BUNDLE_IDS` / `GOOGLE_CLIENT_IDS`
- `STRAVA_VERIFY_MODE` — `stub` (default) or `prod`. Prod requires `STRAVA_CLIENT_ID` / `STRAVA_CLIENT_SECRET` / `STRAVA_REDIRECT_URI`
- `EMAIL_BACKEND` — `console` (default, dev) or `smtp` (slot, set `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS`)
- `SENTRY_DSN` — optional, opt-in error tracking. When set, exceptions raised in routes/middleware are captured. `SENTRY_ENVIRONMENT` (default `production`), `SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE` (default `0`) are optional knobs
- `INTERNAL_API_TOKEN` — shared secret for `POST /internal/run-reminders`; required for the reminder cron. Unset → endpoint returns 503
- `DEV_NO_ACTIVITY_LIMITS` — dev-only: when `1`/`true`/`yes`, bypass all capture-eligibility minimums (duration / distance / anti-cheat / integrity / area). Production must never set this

---

## Architecture

Finished activities POST to authenticated `/activities/analyze`. The backend recomputes route metrics, anti-cheat score, zone detection, H3 cells, ownership transitions, and scoring. Persistent rows in `zone_cells` are the source of truth for territory state.

Layers:

- **`services/api/app/`** — FastAPI app (routes / services / repositories / db models). Stateless except for SQLAlchemy + Alembic.
- **`apps/mobile/`** — React Native + Expo SDK 54, Hermes engine. Zustand stores for activity / user state, AsyncStorage for persistence.
- **`alembic/versions/`** — 38 migrations.
- **`fixtures/traces/`** — synthetic GPS fixtures for replay tests.
- **`artifacts/beta_runs/`** — closed-beta result reports (private trace inputs are not committed).

Map renderer: `react-native-maps` — Apple Maps on iOS, Google Maps on Android. Both work with in-app purchases and the App Store / Play Store. No tokens or API keys at MVP scale.

---

## Documentation

- `docs/native-testing.md` — iPhone / EAS / Android emulator setup
- `docs/background-tracking.md` — background-location validation
- `docs/web-tutorial.md` — Expo web walkthrough
- `docs/beta-test-plan.md` — closed-beta methodology
- `docs/beta-execution.md` — running a beta + reports
- `docs/trace-replay.md` — replay CLI workflow
- `docs/anti-cheat-calibration.md` — calibration loop
- `docs/sanitizing-real-traces.md` — privacy guard for real GPS imports
- `docs/gdpr/operations.md` — retention / backup / deletion cascade runbook
- `docs/gdpr/privacy-policy-de.md` — Art. 13 / 14 user-facing policy (Vorlage)
- `docs/gdpr/processing-records.md` — Art. 30 internal records
- `docs/oauth-roadmap.md` — production Apple / Google OAuth wiring
- `docs/deploy.md` — production deploy recipe (nginx + uvicorn + Postgres + Let's Encrypt)

---

## Limitations

- Local email / password auth as primary; OAuth + Strava in stub mode by default
- Region detection uses bbox tables (good for German Bundesländer at MVP scale, not polygon-accurate)
- Background-tracking reliability is only verified under foreground; the EAS dev build is scaffolded but not yet certified across iOS / Android variants
- SQLite tests are fast tests; not equivalent to Postgres / PostGIS production behaviour
- Email reset uses the console backend by default — production SMTP is scaffolded, not configured
