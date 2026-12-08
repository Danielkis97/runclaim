# Trace Replay

Trace exports contain GPS coordinates. Only share them with trusted developers.

## Export

Enable Beta Diagnostics in Settings, open Diagnostics, and use Export Last Activity Trace. The current fallback displays JSON in-app. Save/share integration can be added later with Expo FileSystem/Sharing.

Trace exports must not include auth tokens, passwords, or email.

## Replay

Dry run, no ownership writes:

```powershell
python -m app.tools.replay_trace fixtures/traces/closed_loop_valid.json
```

Persist through the normal analyze endpoint:

```powershell
python -m app.tools.replay_trace fixtures/traces/closed_loop_valid.json --persist
```

Include debug report:

```powershell
python -m app.tools.replay_trace fixtures/traces/closed_loop_valid.json --debug
```

Batch replay:

```powershell
python -m app.tools.batch_replay_traces fixtures/traces
```

Generate beta report:

```powershell
python -m app.tools.generate_beta_report fixtures/traces --manifest fixtures/traces/beta_expected_outcomes.json
```

Summarize beta reports:

```powershell
python -m app.tools.summarize_beta_runs artifacts/beta_runs/reports
```

With issue manifest:

```powershell
python -m app.tools.summarize_beta_runs artifacts/beta_runs/reports --issues artifacts/beta_runs/private/beta_issues.json
```

Outputs are written to:

```text
artifacts/beta_reports/
```

The optional manifest maps trace filenames to expected outcomes:

```json
{
  "closed_loop_valid_android_001.json": {
    "expected_status": "valid_capture",
    "notes": "Normal park loop, should capture"
  }
}
```

Reports generated from private traces may contain sensitive location-derived summaries. Treat them as private artifacts.

## Fixture Policy

`fixtures/traces/` contains synthetic examples. Do not commit private real traces. Use `fixtures/traces/private/` locally or keep real exports outside the repo.
