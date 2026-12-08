# Beta Execution

## Storage

Private real traces:

```text
artifacts/beta_runs/private/
```

Generated summaries:

```text
artifacts/beta_runs/reports/
```

Do not commit real GPS traces.

## Process

1. Install development build on device.
2. Confirm backend is reachable through LAN IP.
3. Run the minimum Phase 11 test set from `docs/beta-test-plan.md`.
4. Export each trace from Diagnostics.
5. Store trace JSON in `artifacts/beta_runs/private/`.
6. Add expected outcomes to `beta_expected_outcomes.json`.
7. Generate report:

```powershell
python -m app.tools.generate_beta_report artifacts/beta_runs/private --manifest artifacts/beta_runs/private/beta_expected_outcomes.json --output-dir artifacts/beta_runs/reports
```

8. Summarize reports:

```powershell
python -m app.tools.summarize_beta_runs artifacts/beta_runs/reports
```

9. Add optional issue manifest if needed:

```powershell
python -m app.tools.summarize_beta_runs artifacts/beta_runs/reports --issues artifacts/beta_runs/private/beta_issues.json
```

10. Convert failed traces and calibration candidates into issues using `docs/beta-issue-taxonomy.md`.

## Calibration Decisions

Do not change thresholds from one trace. Prefer sanitized regression fixtures and batch replay before any anti-cheat or loop-detection change.
