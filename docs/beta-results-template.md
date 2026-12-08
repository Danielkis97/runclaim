# Beta Results Template

- Beta run date:
- Number of testers:
- Devices:
- Activities:
- Build type:
- Report folder:
- Expected outcome manifest:
- Issue manifest:
- Trace storage: `artifacts/beta_runs/private/`
- Report output: `artifacts/beta_runs/reports/`

## Summary

- Total traces:
- Passed:
- Failed:
- Errors:
- Valid captures:
- Valid no-captures:
- Invalid for capture:

## Top Issues

| Category | Severity | Trace | Device | Expected | Actual | Next action |
| --- | --- | --- | --- | --- | --- | --- |

## Calibration Candidates

| Trace | Expected | Actual | Anti-cheat | Zone | Area | Suspected area | Decision |
| --- | --- | --- | ---: | --- | ---: | --- | --- |

## Fixed Issues

- 

## Open Issues

- 

## Next Beta Run Plan

- 

## Commands

```powershell
python -m app.tools.generate_beta_report artifacts/beta_runs/private --manifest artifacts/beta_runs/private/beta_expected_outcomes.json --output-dir artifacts/beta_runs/reports
python -m app.tools.summarize_beta_runs artifacts/beta_runs/reports --issues artifacts/beta_runs/private/beta_issues.json
```

If no issue manifest exists, omit `--issues`.
