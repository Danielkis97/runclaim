# Beta Build Checklist

## Backend

- [ ] Docker Postgres running.
- [ ] Alembic migrated.
- [ ] `JWT_SECRET` set.
- [ ] `ALLOW_DEV_USER_FALLBACK=false`.
- [ ] API reachable via LAN IP.
- [ ] `/health` returns ok.
- [ ] `/health/deep` returns `database: ok`.
- [ ] Auth register/login works.
- [ ] Windows Firewall allows inbound TCP `8000` for physical phone tests.

## Mobile

- [ ] `.env` configured.
- [ ] `EXPO_PUBLIC_API_BASE_URL` uses LAN IP for physical device.
- [ ] `localhost` is not used on a physical phone.
- [ ] Mapbox token configured if testing map polygons.
- [ ] Development build installed.
- [ ] Expo Go used only for foreground sanity checks, not background reliability proof.
- [ ] Background permissions enabled.
- [ ] Tracking profile selected.
- [ ] Diagnostics mode enabled only for testers.

## Android

- [ ] Background location permission granted.
- [ ] Foreground service notification visible.
- [ ] Battery optimization disabled if needed.
- [ ] Screen-lock test performed.

## iOS

- [ ] Always location granted if applicable.
- [ ] Background location enabled.
- [ ] Development build installed.

## Data Safety

- [ ] Traces exported intentionally.
- [ ] Traces not committed to git.
- [ ] Private trace storage path used.
