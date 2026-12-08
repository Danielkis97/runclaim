# GDPR Operations Runbook

Periodic operational tasks that enforce the data-protection commitments
documented in `privacy-policy-de.md`. None of these are user-facing; they
all run server-side on a schedule.

---

## GPS Retention Pruning

**What it does:** Deletes raw `gps_points` rows older than each user's
`gps_retention_days` setting. Activity summary metrics (distance, pace,
score) stay intact — only the raw lat/lng/timestamp samples are removed.
Users with `gps_retention_days IS NULL` keep everything until account
deletion (their explicit opt-out).

**Tool:** `python -m app.tools.prune_gps [--dry-run]`

**Suggested cadence:** Once per day, off-peak.

### Linux (systemd-timer, production)

`/etc/systemd/system/runclaim-prune-gps.service`:

```ini
[Unit]
Description=RunClaim GPS retention pruning
After=network.target

[Service]
Type=oneshot
User=runclaim
Group=runclaim
WorkingDirectory=/opt/runclaim
Environment=DATABASE_URL=postgresql+psycopg://runclaim:***@db.internal:5432/runclaim
ExecStart=/opt/runclaim/.venv/bin/python -m app.tools.prune_gps
StandardOutput=journal
StandardError=journal
```

`/etc/systemd/system/runclaim-prune-gps.timer`:

```ini
[Unit]
Description=Run RunClaim GPS pruning daily

[Timer]
OnCalendar=*-*-* 03:15:00
Persistent=true

[Install]
WantedBy=timers.target
```

Enable and start:

```bash
systemctl daemon-reload
systemctl enable --now runclaim-prune-gps.timer
systemctl list-timers runclaim-prune-gps  # confirm next run
```

### Linux (crontab fallback)

```cron
15 3 * * * cd /opt/runclaim && /opt/runclaim/.venv/bin/python -m app.tools.prune_gps >> /var/log/runclaim-prune-gps.log 2>&1
```

### Windows Task Scheduler (dev/staging)

```powershell
$action = New-ScheduledTaskAction -Execute "I:\FirstMillion\runclaim-mvp\.venv\Scripts\python.exe" `
  -Argument "-m app.tools.prune_gps" `
  -WorkingDirectory "I:\FirstMillion\runclaim-mvp"
$trigger = New-ScheduledTaskTrigger -Daily -At 03:15
Register-ScheduledTask -TaskName "RunClaim-PruneGPS" -Action $action -Trigger $trigger
```

### Cloud schedulers

- **Fly.io / Railway:** define a cron job in the service config (Fly cron
  machines, Railway cron jobs) pointing at the same command.
- **Kubernetes:** `CronJob` resource with the same env + entrypoint.
- **AWS:** EventBridge schedule → ECS task or Lambda. The repo Python
  module is straightforward to repackage as a Lambda handler that calls
  `prune()` directly.

### Smoke test before flipping the timer on

```powershell
$env:DATABASE_URL = "<your prod url>"
python -m app.tools.prune_gps --dry-run
# expected: "would delete N points across M users (K opted out)"
```

Only enable the timer after a green dry-run.

### What success looks like

A daily log line like

```
deleted 1234 points across 87 users (15 opted out)
```

If the count never drops to zero on a quiet day, the retention windows are
correctly catching new points crossing the deadline. If `users_opted_out`
keeps growing relative to `users_processed`, consider revisiting the UX
default in `ProfileScreen` (currently `Nie` = keep forever).

---

## Account Deletion Cascade

The DELETE `/auth/me` endpoint already deletes per-user state inline (see
`delete_user` in `services/auth.py`). No scheduled job needed. The deletion
covers:

- `password_reset_tokens` (pending reset attempts)
- `point_events`, `leaderboard_entries`, `capture_events`
- `privacy_zones`, owned `zone_cells` reset to neutral
- `gps_points`, `detected_zones`, `activities`
- The user row itself

If new tables are added that reference `users.id`, the cascade list in
`delete_user` MUST be updated in the same PR.

---

## Backup Cleanup

When a user deletes their account, backups still contain their data until
the next rotation cycle. **Policy:** backups older than 30 days are
discarded so a delete request is honoured within the 30-day window
mentioned in the privacy policy. Exact rotation depends on the hosting
provider — document the cycle in `hosting-notes.md` when the production
host is chosen.

---

## Operational Audit Trail

Run quarterly to verify:

- The systemd timer (or equivalent) is still active
- The override file `services/api/calibration/anti_cheat_thresholds.json`
  is current — see `docs/anti-cheat-calibration.md`
- No new tables reference `users.id` without a corresponding line in
  `delete_user`
- Backup rotation matches the 30-day commitment

Track findings in `docs/gdpr/processing-records.md` under a new "Audit
History" section so the trail accumulates over time.
