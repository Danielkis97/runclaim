# Anti-Cheat

## GPS Plausibility

Route cleaning sorts samples, removes duplicates, removes isolated high-speed/high-accuracy outliers, and computes GPS quality from median accuracy and outlier count.

## Speed Checks

Segments above `25 km/h` reduce trust. Segments above `30 km/h` are treated as invalid for normal walking/running scoring.

## Teleport Detection

Repeated jumps over `200 m` in under `30 s` reduce the score. This catches retained high-confidence jumps that cannot be safely treated as isolated GPS noise.

## Bad Accuracy

Median GPS accuracy worse than the configured maximum caps GPS quality and makes capture ineligible through the anti-cheat threshold.

## Score Thresholds

- `90-100`: verified-quality activity
- `75-89`: valid
- `70-74`: valid but reduced confidence
- `<70`: saved but not eligible for capture/leaderboard scoring

Phase 1.1 is intentionally conservative and does not expose detailed anti-cheat reasons to users.
