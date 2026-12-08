"""Expo Push delivery.

We use Expo's `https://exp.host/--/api/v2/push/send` endpoint to fan out to
both iOS and Android via a single API. The endpoint accepts up to 100
messages per call; we batch automatically.

In dev (`PUSH_BACKEND=console`, the default) we just print the payload to
stderr — same convention as email_service. In production, set
`PUSH_BACKEND=expo` to actually hit the relay.
"""

from __future__ import annotations

import os
import sys
from datetime import datetime, timezone
from typing import Iterable

import httpx
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import json
from datetime import timedelta

from app.db.models import NotificationLog, PushToken, User, now_utc

# Same-category pushes within this window collapse into the existing
# unread notification rather than creating a fresh row. Keeps the inbox
# tidy when a popular friend gives kudos to three runs in a row.
PUSH_MERGE_WINDOW = timedelta(minutes=5)
MERGEABLE_CATEGORIES = {"kudos", "achievement"}

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
BATCH_SIZE = 100

# Categories the UI exposes as opt-out toggles. Anything not listed stays
# always-on (e.g. password_reset confirmations) — but since the catalog of
# send_to_user callers is small, we mute by exact-string match without an
# explicit allow-list of mutable categories. Keep this set in sync with
# the toggle order in SettingsScreen.
MUTABLE_CATEGORIES = {
    "achievement",
    "kudos",
    "default",  # friend request + spectator + group invites
    "territory_attack",
    "goal_completed",
    "streak_reminder",
    "goal_reminder",
    "plan_reminder",
    "weekly_recap",
    "season_result",
    "monthly_recap",
    "comeback_nudge",
}


def is_category_muted(user: "User | None", category: str) -> bool:
    """True iff ``category`` is mutable and the user has muted it (CSV column)."""
    if category not in MUTABLE_CATEGORIES:
        return False
    if user is None or not user.muted_push_categories:
        return False
    muted = {c.strip() for c in user.muted_push_categories.split(",") if c.strip()}
    return category in muted


def _backend() -> str:
    return os.getenv("PUSH_BACKEND", "console").lower()


# Title suffix syntax: "(x3)" trailing. _extract_count returns 1 if no suffix.
def _extract_count(title: str) -> int:
    import re
    match = re.search(r"\(x(\d+)\)\s*$", title)
    if match:
        return int(match.group(1))
    return 1


def _title_with_count(latest_title: str, count: int) -> str:
    import re
    base = re.sub(r"\s*\(x\d+\)\s*$", "", latest_title).strip()
    return f"{base} (x{count})"


def register_token(db: Session, user_id: str, expo_token: str, platform: str | None) -> PushToken:
    """Idempotent registration — duplicates by (user_id, expo_token) update
    last_seen_at instead of inserting a fresh row."""
    existing = (
        db.query(PushToken)
        .filter(PushToken.user_id == user_id, PushToken.expo_token == expo_token)
        .first()
    )
    now = datetime.now(timezone.utc)
    if existing is not None:
        existing.last_seen_at = now
        if platform:
            existing.platform = platform
        db.commit()
        return existing
    row = PushToken(
        user_id=user_id,
        expo_token=expo_token,
        platform=platform,
        created_at=now,
        last_seen_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def unregister_token(db: Session, user_id: str, expo_token: str) -> int:
    deleted = (
        db.query(PushToken)
        .filter(PushToken.user_id == user_id, PushToken.expo_token == expo_token)
        .delete(synchronize_session=False)
    )
    db.commit()
    return deleted


def send_to_user(
    db: Session,
    user_id: str,
    title: str,
    body: str,
    data: dict | None = None,
    category: str = "default",
    dedup_key: str | None = None,
) -> int:
    """Look up every device the user has registered and dispatch a single
    notification to all of them. Returns the count of messages sent.

    Per-category opt-out: if the recipient has muted this category in their
    profile, we drop the message entirely (returns 0).

    Idempotency: when ``dedup_key`` is given (the cron reminder senders do this),
    the inbox row is inserted under a UNIQUE constraint on that key. Two
    concurrent runs race the INSERT; only one wins — the loser hits an
    IntegrityError, is rolled back, and returns 0 WITHOUT dispatching, so the
    user is never double-pushed. This is the real fire-once guard; a plain
    SELECT pre-check is check-then-act and does not hold under a hung/overlapping
    cron."""
    if category in MUTABLE_CATEGORIES and is_category_muted(db.get(User, user_id), category):
        return 0
    if dedup_key is not None:
        # Atomic claim. If the unique INSERT fails, another run already sent
        # this bucket — short-circuit before dispatching anything.
        db.add(NotificationLog(
            user_id=user_id,
            category=category,
            title=title[:255],
            body=body[:500],
            data_json=json.dumps(data) if data else None,
            dedup_key=dedup_key,
            created_at=now_utc(),
        ))
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            return 0
        return _dispatch_to_tokens(db, user_id, title, body, data, category)
    # Persist to the in-app inbox even if no push tokens are registered yet.
    # Mute check already happened above so suppressed pushes don't show up
    # in the inbox either — the user opted out, end of story.
    try:
        now = now_utc()
        merged = False
        if category in MERGEABLE_CATEGORIES:
            recent = (
                db.query(NotificationLog)
                .filter(
                    NotificationLog.user_id == user_id,
                    NotificationLog.category == category,
                    NotificationLog.read_at.is_(None),
                    NotificationLog.created_at >= now - PUSH_MERGE_WINDOW,
                )
                .order_by(NotificationLog.created_at.desc())
                .first()
            )
            if recent is not None:
                # Bump the existing row instead of creating a new one. Title
                # gets a count suffix; body stays the latest message so the
                # most recent context is what the user sees.
                count = _extract_count(recent.title) + 1
                recent.title = _title_with_count(title, count)[:255]
                recent.body = body[:500]
                recent.data_json = json.dumps(data) if data else None
                recent.created_at = now
                db.commit()
                merged = True
        if not merged:
            db.add(NotificationLog(
                user_id=user_id,
                category=category,
                title=title[:255],
                body=body[:500],
                data_json=json.dumps(data) if data else None,
                created_at=now,
            ))
            db.commit()
    except Exception:
        # The log is convenience, never block the push on a write failure.
        try:
            db.rollback()
        except Exception:
            pass
    return _dispatch_to_tokens(db, user_id, title, body, data, category)


def _dispatch_to_tokens(
    db: Session,
    user_id: str,
    title: str,
    body: str,
    data: dict | None,
    category: str,
) -> int:
    """Fan a single notification out to all of the user's registered devices.
    Returns the number of messages sent (0 if no tokens)."""
    tokens = [row.expo_token for row in db.query(PushToken).filter(PushToken.user_id == user_id).all()]
    if not tokens:
        return 0
    messages = [
        {
            "to": token,
            "title": title,
            "body": body,
            "data": {**(data or {}), "category": category},
            "sound": "default",
            "priority": "high" if category in {"territory_attack", "achievement"} else "default",
            "channelId": category,
            # Mirrored at the top level for dev logging convenience; Expo
            # ignores unknown fields so this is safe to send to prod too.
            "category": category,
        }
        for token in tokens
    ]
    _dispatch(messages)
    return len(messages)


def _dispatch(messages: list[dict]) -> None:
    backend = _backend()
    if backend == "expo":
        for i in range(0, len(messages), BATCH_SIZE):
            batch = messages[i : i + BATCH_SIZE]
            try:
                response = httpx.post(EXPO_PUSH_URL, json=batch, timeout=10.0)
                if response.status_code >= 400:
                    print(
                        f"[push] expo relay returned {response.status_code}: {response.text[:200]}",
                        file=sys.stderr,
                    )
            except httpx.HTTPError as exc:
                print(f"[push] expo relay unreachable: {exc}", file=sys.stderr)
                _log_to_stderr(batch)
    else:
        _log_to_stderr(messages)


def _log_to_stderr(messages: Iterable[dict]) -> None:
    for m in messages:
        print(
            f"[push] {m['to']} | {m.get('category', 'default')} | {m.get('title')!r}: {m.get('body')!r}",
            file=sys.stderr,
        )
