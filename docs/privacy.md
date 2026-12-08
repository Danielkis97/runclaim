# Privacy

Phase 7 adds persisted per-user privacy zones and privacy-safe map output.

Privacy zones:

- `home`
- `work`
- `custom`
- `military`

Private cells are persisted and can count for the owner. Public map output does not expose raw GPS tracks, emails, other users' privacy-zone centers, or exact route geometry.

Map privacy fields:

- `owner_is_current_user`
- `display_owner_label`
- `privacy_status`

If a cell is private and the requester is not the owner, `owner_user_id` is returned as `null` and the display label is `Private`.

Military mode is still simplified: it relies on the same anonymized map behavior. Stronger route generalization and anonymous leaderboard settings remain future work.
