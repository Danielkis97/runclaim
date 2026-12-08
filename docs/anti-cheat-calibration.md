# Anti-Cheat Calibration

Do not weaken anti-cheat from one activity.

## Current Protections

- GPS plausibility: accuracy, jumps, gaps, outliers.
- Speed checks: implausible segment speed and sustained unrealistic speed.
- Teleport detection: large movement over short time.
- Route consistency: rejects open/out-and-back false captures.
- Minimums: distance, duration, area, claim integrity.

## Review Process

1. Export trace from Diagnostics.
2. Replay with `--debug`.
3. Compare expected status with actual status.
4. Check whether failure is GPS quality, speed, loop detection, or minimums.
5. Test at least several similar traces before changing thresholds.

## Expected False Positives

- Dense urban canyons.
- Forest trails with poor satellite lock.
- Phone battery saver throttling location.
- iOS/Android background permission changes mid-activity.

## Safe Tuning

- Prefer route cleaning improvements over lower anti-cheat thresholds.
- Keep server authoritative.
- Keep detailed anti-cheat internals out of normal UI.
- Re-run fixture and real-trace batches after every threshold change.

## Calibration Candidate Signals

- expected status differs from actual status
- anti-cheat score near threshold, especially 65-75
- expected loop has no detected zone
- detected area is extremely off
- backend distance differs significantly from app preview
- invalid_for_capture from GPS quality when tester expected a valid activity

## Applying a Calibration (Phase 14)

The thresholds live in `AntiCheatThresholds` (`services/api/app/services/anti_cheat.py`). An optional override file `services/api/calibration/anti_cheat_thresholds.json` is loaded on import; without it the dataclass defaults stay in effect.

Two commands close the loop:

```powershell
python -m app.tools.summarize_beta_runs artifacts\beta_runs\reports --apply-calibration
python -m app.tools.apply_calibration artifacts\beta_runs\reports\calibration_proposal.json
```

1. `summarize_beta_runs --apply-calibration` writes `calibration_proposal.json` alongside the summary. The scale is capped at ±5 % per direction and only applied when at least `min_samples` (default 3) traces of the same skew exist. Below that, no fields are touched.
2. `apply_calibration` re-scores every fixture from `fixtures/traces/` (using the matching `beta_expected_outcomes.json`) with both the current defaults and the proposed thresholds. If any fixture that previously matched its expected status would regress, the tool rejects the proposal with exit code 2 and **does not write** the override file. On success the override is written and the next backend start picks it up automatically.

Always re-run the fixture suite and a representative beta batch after every accepted change — never tune from a single observation.
