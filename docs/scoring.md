# Scoring

## Capture Score

`sqrt(area_m2) * activity_factor * effort_modifier * claim_integrity * anti_cheat_confidence`

The area term is square-root scaled so large rural loops are rewarded without dominating linearly.

## Activity Factor

- Walk: `0.85`
- Power walk: `0.90`
- Jog: `1.00`
- Run: `1.05`
- Verified run: `1.10`

## Effort Modifier

The engine accepts an effort modifier and clamps it to `0.80..1.15`. Phase 1.1 does not yet calculate personal improvement or steady pace from history.

## Claim Integrity

Claim integrity is not shape beauty. It represents GPS continuity and route plausibility. Current implementation derives it from route GPS quality and outlier count.

## Anti-Cheat Confidence

`anti_cheat_score / 100`. Capture score is zero below the configured capture threshold.

## Decay

- `0 <= t < 12h`: `1.00`
- `12h <= t < 96h`: starts at `0.80` and decays linearly to `0.60`
- `96h+`: `0.60`
