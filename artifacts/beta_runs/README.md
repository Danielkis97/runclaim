# Beta Runs

Use this local-only structure for controlled beta execution.

- `private/`: exported real traces and expected/issue manifests. Do not commit real GPS data.
- `reports/`: generated beta reports and summaries. Treat reports from private traces as sensitive.
- `beta_expected_outcomes.example.json`: copy/update this into `private/beta_expected_outcomes.json` before a run.

The `.gitignore` keeps private traces and generated reports out of git.
