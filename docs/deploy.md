# RunClaim — Production Deploy (Vultr Reference Setup)

End-to-end recipe to get the backend running on a fresh Vultr (or any equivalent
Ubuntu) VPS so an Expo Go / EAS dev build can hit it over HTTPS.

## Server sizing

| Spec | Reason |
|---|---|
| **2 GB RAM / 2 vCPU / 64 GB NVMe** | uvicorn (2 workers) + Postgres + nginx with no swap |
| **Ubuntu 22.04 LTS or 24.04 LTS** | Python wheels (h3, shapely, psycopg) are happiest on glibc; avoid Alpine |
| **1 IPv4 + IPv6** | Standard |

Vultr High Frequency Compute (~12 USD / month) is the sweet spot. Regular Cloud
Compute is fine for a smaller test deployment.

## DNS

Point an `A` record `api.runclaim.app` (or any subdomain you control) at the
Vultr IP. You can start with a free `nip.io` (`api.<vultr-ip>.nip.io`) if you
don't have a domain yet — works for Let's Encrypt and HTTPS.

## OS prep

```bash
# As root after first SSH:
apt update && apt upgrade -y
apt install -y \
  python3.12 python3.12-venv python3-dev build-essential \
  postgresql-15 postgresql-contrib \
  nginx certbot python3-certbot-nginx \
  ufw fail2ban git
adduser --gecos "" runclaim
usermod -aG sudo runclaim
mkdir -p /home/runclaim/.ssh
cp /root/.ssh/authorized_keys /home/runclaim/.ssh/
chown -R runclaim:runclaim /home/runclaim/.ssh
chmod 700 /home/runclaim/.ssh
chmod 600 /home/runclaim/.ssh/authorized_keys
```

Optional but recommended: edit `/etc/ssh/sshd_config` to set `PermitRootLogin no`
and `PasswordAuthentication no`, then `systemctl restart sshd`.

## Firewall

```bash
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp     # ssh (or your custom port)
ufw allow 80/tcp     # http (let's encrypt + redirect)
ufw allow 443/tcp    # https
ufw enable
```

## Postgres

```bash
sudo -u postgres psql <<'SQL'
CREATE ROLE runclaim WITH LOGIN PASSWORD 'CHANGE_ME_LONG_RANDOM';
CREATE DATABASE runclaim OWNER runclaim;
GRANT ALL PRIVILEGES ON DATABASE runclaim TO runclaim;
SQL
```

Verify: `sudo -u postgres psql -d runclaim -c '\l'` shows the new DB.

## Code + venv

As `runclaim` user:

```bash
cd ~
git clone https://github.com/Danielkis97/runclaim-mvp.git app
cd app
python3.12 -m venv .venv
.venv/bin/pip install -e .
```

Production `.env` (place at `/home/runclaim/app/.env` and `chmod 600`):

```
DATABASE_URL=postgresql+psycopg://runclaim:CHANGE_ME_LONG_RANDOM@localhost:5432/runclaim
JWT_SECRET=<openssl rand -hex 32>
ENVIRONMENT=production          # REQUIRED in prod: activates the startup fail-hard guard (refuses to boot with a default/short JWT_SECRET or any dev bypass flag)
ALLOW_DEV_USER_FALLBACK=false
PUSH_BACKEND=expo
OAUTH_VERIFY_MODE=prod          # REQUIRED in prod: the startup guard refuses 'stub' (it accepts forged id_tokens). Configure Apple/Google client IDs to enable OAuth sign-in; left unconfigured, OAuth simply rejects all attempts (safe).
STRAVA_VERIFY_MODE=stub         # flip to prod when Strava developer account is approved
EMAIL_BACKEND=console           # flip to smtp + add SMTP_HOST/PORT/USER/PASS when needed
```

Run migrations:

```bash
cd ~/app
.venv/bin/python -m alembic upgrade head
```

## systemd service

`/etc/systemd/system/runclaim-api.service`:

```ini
[Unit]
Description=RunClaim FastAPI
After=network.target postgresql.service

[Service]
User=runclaim
WorkingDirectory=/home/runclaim/app
EnvironmentFile=/home/runclaim/app/.env
ExecStart=/home/runclaim/app/.venv/bin/uvicorn services.api.app.main:app \
  --host 127.0.0.1 --port 8000 --workers 2 --proxy-headers --forwarded-allow-ips=127.0.0.1
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload
systemctl enable --now runclaim-api
systemctl status runclaim-api    # should be active (running)
journalctl -u runclaim-api -f    # tail logs
```

## nginx + TLS

`/etc/nginx/sites-available/runclaim`:

```nginx
server {
    listen 80;
    server_name api.runclaim.app;
    location / { return 301 https://$host$request_uri; }
}

server {
    listen 443 ssl http2;
    server_name api.runclaim.app;

    # Let's Encrypt populates these after the first certbot run.
    ssl_certificate     /etc/letsencrypt/live/api.runclaim.app/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.runclaim.app/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    client_max_body_size 8m;   # avatars are base64 data URIs up to ~512 KB

    location / {
        proxy_pass http://127.0.0.1:8000/;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

```bash
ln -s /etc/nginx/sites-available/runclaim /etc/nginx/sites-enabled/
nginx -t
systemctl reload nginx

# Provision Let's Encrypt — answers DNS-01 / HTTP-01 challenge and rewrites
# the listen 443 block above.
certbot --nginx -d api.runclaim.app --redirect --agree-tos -m you@example.com -n
```

Auto-renewal is handled by the `certbot.timer` systemd unit that the package
installs by default.

## Mobile pointing

In `apps/mobile/.env`:

```
EXPO_PUBLIC_API_BASE_URL=https://api.runclaim.app
```

Then `npm.cmd start` as usual. Phone connects to Metro on the LAN for the JS
bundle and to the Vultr backend for API calls.

For an EAS dev build the `.env` baked into the build serves the same role —
swap to a staging vs production URL via separate `.env.development` /
`.env.production` files.

## Backup

Nightly Postgres dump rotated at 14 days:

```bash
mkdir -p /home/runclaim/backups
cat > /home/runclaim/backup.sh <<'SH'
#!/usr/bin/env bash
set -euo pipefail
TS=$(date +%Y%m%d-%H%M)
pg_dump -U runclaim -d runclaim -Fc -f /home/runclaim/backups/runclaim-$TS.dump
find /home/runclaim/backups -name 'runclaim-*.dump' -mtime +14 -delete
SH
chmod +x /home/runclaim/backup.sh

# crontab -e (as runclaim user)
# 0 3 * * * /home/runclaim/backup.sh >>/home/runclaim/backups/cron.log 2>&1
```

Plus enable Vultr's built-in weekly snapshots (~1 USD / month per instance).

### Reminder cron (push notifications)

Streak / weekly-goal reminders are server-driven via `POST /internal/run-reminders`,
gated by the `X-Internal-Token` header matching the `INTERNAL_API_TOKEN` env var.
Run every 30 min — the endpoint is idempotent (dedupes per-user-per-day):

```bash
# /etc/systemd/system/runclaim-api.service [Service] section adds:
# Environment=INTERNAL_API_TOKEN=<32-byte-hex-secret>

# crontab -e (as runclaim user)
# */30 * * * * curl -fsS -X POST -H "X-Internal-Token: $INTERNAL_API_TOKEN" \
#   http://127.0.0.1:8000/internal/run-reminders >/dev/null

# Weekly Season Recap — Monday 06:05 UTC (after the ISO week closes Sun 24:00).
# Idempotent (one push per user per ISO week), so a late/overlapping run is safe.
# 5 6 * * 1 curl -fsS -X POST -H "X-Internal-Token: $INTERNAL_API_TOKEN" \
#   http://127.0.0.1:8000/internal/run-weekly-recap >/dev/null

# Season settlement — 1st of month 06:15 UTC (after the calendar month closes).
# Idempotent (settles each closed monthly season exactly once), so a late/overlapping run is safe.
# 15 6 1 * * curl -fsS -X POST -H "X-Internal-Token: $INTERNAL_API_TOKEN" \
#   http://127.0.0.1:8000/internal/run-season-settlement >/dev/null

# Monthly Recap — 1st of month 06:30 UTC (AFTER settlement at 06:15). Idempotent
# (one push per user per month) and gated on the season being settled, so a late
# or failed settlement is safe: re-trigger after it succeeds.
# 30 6 1 * * curl -fsS -X POST -H "X-Internal-Token: $INTERNAL_API_TOKEN" \
#   http://127.0.0.1:8000/internal/run-monthly-recap >/dev/null

# Bundesland-Champion settlement — 1st of month 06:20 UTC (after season-settlement 06:15,
# before monthly-recap 06:30). Catch-up + per-user idempotent, so a late/overlapping run is safe.
# 20 6 1 * * curl -fsS -X POST -H "X-Internal-Token: $INTERNAL_API_TOKEN" \
#   http://127.0.0.1:8000/internal/run-region-settlement >/dev/null

# Comeback nudge — once daily 17:00 UTC. One soft push per lapse episode for users
# inactive >= COMEBACK_THRESHOLD_DAYS (default 14). Idempotent (per-episode dedup).
# 0 17 * * * curl -fsS -X POST -H "X-Internal-Token: $INTERNAL_API_TOKEN" \
#   http://127.0.0.1:8000/internal/run-comeback-nudges >/dev/null
```

All `/internal/*` endpoints share the same gate: without `INTERNAL_API_TOKEN` set they return 503 — safe default.

## Deploy a code update

```bash
ssh runclaim@<vultr-ip>
cd ~/app
git pull
.venv/bin/pip install -e .
.venv/bin/python -m alembic upgrade head
sudo systemctl restart runclaim-api
```

Health check: `curl https://api.runclaim.app/health/deep` should return
`{"status":"ok","database":"ok"}`.

## Rollback

```bash
cd ~/app
git log --oneline -10                       # find the previous good commit
git checkout <previous-sha>
.venv/bin/python -m alembic downgrade -1    # only if a migration shipped in the bad commit
sudo systemctl restart runclaim-api
```

## What does NOT live on this server

- Apple / Google OAuth keys — those go into the `.env` once you create the
  developer accounts. Code already supports `OAUTH_VERIFY_MODE=prod`.
- Strava client id/secret — same story, flip `STRAVA_VERIFY_MODE=prod`.
- Mapbox token — not used; the territory map renders via `react-native-maps`.
- Push notification credentials — Expo Push handles APNs / FCM in the Expo
  cloud for both Expo Go and EAS builds.

## Open follow-ups before opening to public

- Move avatar data URIs to a real blob store (currently inflates `users` rows)
- Wire production SMTP (SendGrid / Postmark / Mailgun) and flip `EMAIL_BACKEND`
- Region polygons (real GADM data) to replace the bbox lookup
- Switch `OAUTH_VERIFY_MODE` and `STRAVA_VERIFY_MODE` to `prod` once developer
  accounts are approved
- Add Sentry or another error monitor (the codebase doesn't ship one yet)
- Verify GDPR retention cron runs on this host (see `docs/gdpr/operations.md`)
