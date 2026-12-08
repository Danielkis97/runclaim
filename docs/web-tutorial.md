# Running RunClaim on a PC Browser

This walkthrough turns a Windows dev box into a full RunClaim test
station: FastAPI backend on SQLite, Expo bundled for the web target,
both reachable in the same browser. It is the fastest way to drive
Phase 7 (auth) and Phase 10 (profile/account) end to end without any
phone or emulator.

What you **can** test on the web target:

- Register / Login / `/auth/me`
- Settings + Edit profile (display name, email, username)
- Change password, delete account (Phase 10)
- Leaderboards, Home, Diagnostics, TerritoryMap placeholder

What you **cannot** test on the web target (native-only):

- LiveActivity recording (`expo-task-manager` has no web shim)
- Background tracking / locked-screen GPS (Phase 8)
- Mapbox polygon rendering (no `@rnmapbox/maps` in the bundle)

For those, you still need a physical device with an EAS development
build — see `docs/background-tracking.md`.

## Prerequisites

- Windows 10/11 with PowerShell
- Python 3.12+ (3.14 is verified)
- Node.js LTS (v20+ works; v24 verified). `winget install OpenJS.NodeJS.LTS`
- Cloned repo at any path; commands below assume `I:\FirstMillion\runclaim-mvp`

## One-time setup

### Backend (venv + deps + DB)

```powershell
cd I:\FirstMillion\runclaim-mvp
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e .
```

Initialize the SQLite dev DB:

```powershell
$env:DATABASE_URL = "sqlite:///./runclaim-dev.db"
python -m alembic upgrade head
```

Migration `0004` is a no-op on SQLite (the dialect skip is intentional).

### Mobile (npm + web deps)

```powershell
cd I:\FirstMillion\runclaim-mvp\apps\mobile
npm install --strict-ssl=false
Copy-Item .env.example .env
npx expo install react-native-web @expo/metro-runtime react-dom
npm install --save-dev babel-preset-expo babel-plugin-transform-import-meta
```

The last `--save-dev` line is required because `babel.config.js`
references both packages to neutralise `import.meta` references that
`zustand`'s middleware barrel pulls in (Vite-style `import.meta.env`
would otherwise crash the bundle in the browser).

## Daily run

Two terminals. Both stay open.

**Terminal 1 — backend:**

```powershell
cd I:\FirstMillion\runclaim-mvp
.\.venv\Scripts\Activate.ps1
$env:JWT_SECRET = "local-dev-secret-do-not-commit"
$env:ALLOW_DEV_USER_FALLBACK = "false"
$env:DATABASE_URL = "sqlite:///./runclaim-dev.db"
python -m uvicorn services.api.app.main:app --host 127.0.0.1 --port 8000 --reload
```

Confirm it is up:

```powershell
curl http://127.0.0.1:8000/health
# {"status":"ok","service":"runclaim-api"}
```

The CORS origin list in `services/api/app/main.py` already includes
`http://localhost:19006` and `http://127.0.0.1:19006`, so the Expo web
target can talk to it directly.

**Terminal 2 — Expo web:**

```powershell
cd I:\FirstMillion\runclaim-mvp\apps\mobile
npx expo start --web --port 19006
```

The first hit on the bundle takes ~30 s while Metro compiles. After
that it is served from disk cache and reloads in milliseconds.

## URLs

| What | URL |
|---|---|
| App | http://127.0.0.1:19006 |
| Backend root | http://127.0.0.1:8000 — returns `{"detail":"Not Found"}`, which is expected (no root route) |
| Backend health | http://127.0.0.1:8000/health |
| Backend deep health | http://127.0.0.1:8000/health/deep |
| Swagger UI | http://127.0.0.1:8000/docs |

If the app talks to the backend over `localhost`, make sure no firewall
rule blocks loopback traffic on `:8000`. The default Windows firewall
allows loopback automatically.

## Field rules at registration

The backend rejects short inputs with `422 Unprocessable Content`:

- `email`: any non-empty string (no format validation in MVP)
- `username`: 3–40 chars
- `password`: ≥ 8 chars

If you see `Registration failed.` in the UI, open the browser DevTools
network tab and check the 422 body for the failing field.

## Phase 10 walkthrough

1. Open http://127.0.0.1:19006, hard-reload the first time
   (`Ctrl+Shift+R`) so the browser drops any cached early bundle.
2. **Create account** → fill the three fields, submit.
3. Onboarding asks for movement level and privacy defaults.
4. From **Home**, navigate to **Settings**.
5. At the bottom of Settings tap **Edit profile**.
6. ProfileScreen has three sections:
   - *Account*: change display name, email, username → **Save profile**.
   - *Password*: current + new password (min 8 chars) → **Update password**.
   - *Danger zone*: **Delete account** → confirms with a dialog, then
     wipes the user and all dependent rows and returns to the Auth
     screen.

Anything you change is immediately reflected in `/auth/me`
(verifiable via the Swagger UI on `/docs`).

## Troubleshooting

### Browser shows `{"detail":"Not Found"}`

You hit `http://127.0.0.1:8000` (the backend root) instead of the
Expo dev server. FastAPI returns 404 on `/` because no root route is
defined. Open `http://127.0.0.1:19006` instead.

### `Uncaught SyntaxError: Cannot use 'import.meta' outside a module`

The web bundle was built without `babel.config.js` in place, or the
Babel plugins listed above were not installed. Stop Expo, install the
missing dev-deps, and restart with `npx expo start --web --port 19006
--clear` so Metro rebuilds the cache.

### `CORS policy: No 'Access-Control-Allow-Origin' header`

Almost always a secondary symptom of a backend `500`. A FastAPI
exception in the route handler skips the CORS middleware, so the
browser blames CORS. Open the backend terminal and look at the
traceback — the real bug is there.

### `sqlite3.OperationalError: no such table: users`

The `alembic_version` row got out of sync with the schema (typically
after a failed migration). Stop the backend, delete the SQLite file,
re-run migrations:

```powershell
Remove-Item runclaim-dev.db -Force
python -m alembic upgrade head
```

### `Registration failed.` with no other clue

The mobile error handler swallows the server response. Browser
DevTools → Network → click the failing `POST /auth/register` → look
at the 422 body for which field failed validation.

### Expo dev server warns "babel-preset-expo@55.0.22 expected ~54.0.10"

Cosmetic mismatch — the install picked the latest preset, Expo SDK 54
wants the matching minor. Things work, but if you want a clean log:

```powershell
npm install --save-dev babel-preset-expo@~54.0.10
```

## Tearing down

Both servers are foreground processes. `Ctrl+C` in each terminal
exits cleanly. The SQLite file stays on disk; delete it manually if
you want a fresh state next time.
