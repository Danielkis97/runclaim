# Beta Issue Taxonomy

Each issue should include severity, reproducibility, trace file reference, device, route type, expected result, actual result, and next action.

Severity: blocker | high | medium | low

Reproducibility: always | often | sometimes | once

## Tracking Reliability

- background stopped
- screen lock stopped GPS
- duplicate points
- missing points
- app reload recovery failed
- battery optimization issue

## GPS Quality

- large jumps
- poor accuracy
- urban canyon distortion
- forest drift
- slow first fix

## Loop Detection

- false no-capture
- false capture
- wrong polygon
- self-intersection problem
- area too small/too large

## Anti-Cheat

- false invalidation
- too lenient
- speed spike issue
- background provider issue
- bad accuracy issue

## Map UX

- cells confusing
- status unclear
- own/other unclear
- too noisy
- empty state confusing

## Privacy

- private cells leaked
- owner label wrong
- route exposure concern
- privacy zone confusion

## Backend/API

- analysis failed
- auth failed
- duplicate activity problem
- leaderboard mismatch
- stats mismatch
