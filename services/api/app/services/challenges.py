"""Weekly team-challenges.

For every (team_color, metric) pair we lazily ensure a row exists for the
current ISO week. Targets scale with the team's member count so a small
team isn't drowned by a huge one; floor values keep early-stage weeks
meaningful even when membership is tiny.

Challenges are progress-on-read — we don't write a cached value into the
table, we compute the live count against CaptureEvents / Activities each
time /teams/challenges is fetched. This avoids drift and lets us tweak the
metric definition without backfilling.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Activity, CaptureEventModel, TeamChallenge, User, now_utc
from app.services.teams import TEAM_COLORS


@dataclass(frozen=True)
class MetricSpec:
    key: str
    label: str
    per_member: int       # contribution expected per team member over the week
    floor: int            # minimum target regardless of member count


METRICS: list[MetricSpec] = [
    MetricSpec("captures",   "Cells erobern",  per_member=8,      floor=20),
    MetricSpec("distance_m", "Kilometer laufen", per_member=10_000, floor=20_000),
]


def current_week_window(now: datetime | None = None) -> tuple[datetime, datetime]:
    """Returns the Monday 00:00 UTC -> next Monday 00:00 UTC bracket the
    given (default: current) timestamp falls into."""
    moment = (now or now_utc()).astimezone(timezone.utc)
    monday = moment - timedelta(days=moment.weekday())
    start = monday.replace(hour=0, minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=7)


def ensure_current_challenges(db: Session) -> list[TeamChallenge]:
    """Idempotent — creates any missing (team_color, metric) row for the
    current week and returns the full set."""
    start, end = current_week_window()
    member_counts = {
        row.team_color: int(row.count)
        for row in db.query(User.team_color, func.count(User.id).label("count"))
        .filter(User.team_color.isnot(None))
        .group_by(User.team_color)
        .all()
    }

    existing = db.query(TeamChallenge).filter(TeamChallenge.period_start == start).all()
    existing_keys = {(row.team_color, row.metric) for row in existing}

    created: list[TeamChallenge] = []
    for color in sorted(TEAM_COLORS):
        members = member_counts.get(color, 0)
        for spec in METRICS:
            if (color, spec.key) in existing_keys:
                continue
            target = max(spec.floor, members * spec.per_member)
            row = TeamChallenge(
                team_color=color,
                metric=spec.key,
                target=target,
                period_start=start,
                period_end=end,
            )
            db.add(row)
            created.append(row)
    if created:
        db.commit()
    return existing + created


def check_and_notify_completion(db: Session, user_id: str) -> int:
    """After a user's activity is saved, see if their team just crossed any
    challenge target this week and push a notification to every team member
    the first time it does. Returns the number of challenges newly completed.

    Safe to call on every analyze — completed_at is the single-shot guard."""
    from app.services.push import send_to_user

    user = db.get(User, user_id)
    if user is None or not user.team_color:
        return 0
    ensure_current_challenges(db)
    start, _ = current_week_window()
    rows = (
        db.query(TeamChallenge)
        .filter(
            TeamChallenge.team_color == user.team_color,
            TeamChallenge.period_start == start,
            TeamChallenge.completed_at.is_(None),
        )
        .all()
    )
    from app.services.achievements import CATALOG_BY_KEY

    member_ids = [
        row_user.id
        for row_user in db.query(User).filter(User.team_color == user.team_color).all()
    ]
    # [#14] team_champion unlocks the first time the team EVER completes any
    # challenge (the predicate is not week-scoped, and it's identical for every
    # member of the team). Snapshot it ONCE, before this call claims any row, so
    # two challenges crossing their target in the same call can't each observe a
    # fabricated locked->unlocked transition and double-push the badge.
    # champion_pushed then caps it at one badge push per member per call.
    team_already_champion = (
        db.query(TeamChallenge)
        .filter(
            TeamChallenge.team_color == user.team_color,
            TeamChallenge.completed_at.isnot(None),
        )
        .first()
        is not None
    )
    champion_pushed: set[str] = set()

    fired = 0
    for row in rows:
        progress = progress_for_challenge(db, row)
        if progress < row.target:
            continue
        # [#8] Atomic completion latch. completed_at is the single-shot guard,
        # but a plain read/check/write is a check-then-act race: two members
        # finishing near-simultaneous runs that both cross the target would both
        # read completed_at IS NULL and both fan out the pushes (double push,
        # double credit). A conditional UPDATE that only matches while
        # completed_at IS NULL lets exactly ONE writer claim the row; the loser's
        # UPDATE matches 0 rows and skips the fan-out entirely.
        claimed = (
            db.query(TeamChallenge)
            .filter(TeamChallenge.id == row.id, TeamChallenge.completed_at.is_(None))
            .update({TeamChallenge.completed_at: now_utc()}, synchronize_session=False)
        )
        db.commit()
        if not claimed:
            continue
        # Notify every member of the team — including the user whose run
        # closed the gap, since their phone is the source of truth for the
        # toast and we want them to see the celebration too.
        title = "Team-Ziel erreicht!"
        metric_label = "Cells erobert" if row.metric == "captures" else "Kilometer gelaufen"
        body = f"{row.team_color.upper()} hat {metric_label} ({row.target}{' m' if row.metric == 'distance_m' else ''}) geknackt."
        for member_id in member_ids:
            send_to_user(db, member_id, title, body, data={"challenge_id": row.id}, category="achievement")
            # team_champion badge: only on a true locked->unlocked transition
            # (team had no completed challenge before this call) and at most once
            # per member regardless of how many challenges complete in this call.
            if team_already_champion or member_id in champion_pushed:
                continue
            champion_pushed.add(member_id)
            badge = CATALOG_BY_KEY["team_champion"]
            try:
                send_to_user(
                    db,
                    user_id=member_id,
                    title=f"🏅 {badge.title}",
                    body=badge.description,
                    category="achievement",
                    data={"achievement_key": badge.key, "tier": badge.tier},
                )
            except Exception:
                pass
        fired += 1
    return fired


def progress_for_challenge(db: Session, challenge: TeamChallenge) -> int:
    """Live progress count against the challenge's metric in its window."""
    if challenge.metric == "captures":
        return int(
            db.query(func.count(CaptureEventModel.id))
            .join(User, User.id == CaptureEventModel.user_id)
            .filter(
                User.team_color == challenge.team_color,
                CaptureEventModel.created_at >= challenge.period_start,
                CaptureEventModel.created_at < challenge.period_end,
            )
            .scalar() or 0
        )
    if challenge.metric == "distance_m":
        return int(
            db.query(func.coalesce(func.sum(Activity.distance_m), 0))
            .join(User, User.id == Activity.user_id)
            .filter(
                User.team_color == challenge.team_color,
                Activity.created_at >= challenge.period_start,
                Activity.created_at < challenge.period_end,
            )
            .scalar() or 0
        )
    return 0
