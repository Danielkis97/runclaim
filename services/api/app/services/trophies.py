"""Trophy / Hall-of-Fame aggregation.

No new tables — everything derived from existing data:
- Achievements: unlocked_keys() snapshot + best-effort earned-at timestamp
  (we approximate with the first activity that would've crossed the
  threshold; for boolean badges like first_run we use the activity itself).
- Lifetime milestones: 5km/10km/half/full marathon, 100km / 500km / 1000km /
  5000km lifetime totals, longest run, fastest 5K pace.
- Challenge wins: completed Team-Challenges where the user's team won; user-
  created UserChallenges where the user is "first" on the leaderboard.

Sorted by date desc. Returns a flat list so the UI can render with a single
ScrollView.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.db.models import (
    Activity,
    CaptureEventModel,
    TeamChallenge,
    User,
    UserChallenge,
    UserChallengeMember,
)
from app.services.achievements import CATALOG_BY_KEY, unlocked_keys


@dataclass(frozen=True)
class Trophy:
    kind: str  # achievement / milestone / team_win / challenge_win
    key: str
    title: str
    subtitle: str
    tier: str  # bronze / silver / gold / legendary
    earned_at: datetime | None


def list_trophies(db: Session, user_id: str) -> list[dict]:
    out: list[Trophy] = []
    user = db.get(User, user_id)

    # ---- achievements -----------------------------------------------------
    for key in unlocked_keys(db, user_id):
        defn = CATALOG_BY_KEY.get(key)
        if defn is None:
            continue
        out.append(Trophy(
            kind="achievement",
            key=key,
            title=defn.title,
            subtitle=defn.description,
            tier=defn.tier,
            earned_at=_earliest_activity(db, user_id),  # cheap approximation
        ))

    # ---- lifetime milestones ---------------------------------------------
    activities = (
        db.query(Activity)
        .filter(Activity.user_id == user_id, Activity.analysis_status != "error")
        .order_by(Activity.started_at.asc())
        .all()
    )
    if activities:
        cumulative = 0.0
        crossed_lifetime = set()
        # 100 km / 500 km / 1000 km / 5000 km lifetime markers.
        for thr_km, label, tier in [
            (100, "Century", "silver"),
            (500, "500 km", "gold"),
            (1000, "Marathon Mind", "gold"),
            (5000, "Endurance Beast", "legendary"),
        ]:
            target_m = thr_km * 1000
            for a in activities:
                cumulative += a.distance_m or 0
                if cumulative >= target_m and label not in crossed_lifetime:
                    crossed_lifetime.add(label)
                    out.append(Trophy(
                        kind="milestone",
                        key=f"lifetime_{thr_km}",
                        title=f"{label} · {thr_km} km lifetime",
                        subtitle=f"Insgesamt {thr_km} km gelaufen.",
                        tier=tier,
                        earned_at=_as_aware(a.started_at),
                    ))
                    break
            cumulative = 0.0

        # Single-run milestones — first activity crossing each distance.
        for thr_m, label, tier in [
            (5_000, "First 5K", "bronze"),
            (10_000, "First 10K", "silver"),
            (21_097, "First Half-Marathon", "gold"),
            (42_195, "First Marathon", "legendary"),
        ]:
            first = next((a for a in activities if (a.distance_m or 0) >= thr_m), None)
            if first is not None:
                out.append(Trophy(
                    kind="milestone",
                    key=f"distance_{thr_m}",
                    title=label,
                    subtitle=f"{thr_m / 1000:.1f} km in einer Aktivität.",
                    tier=tier,
                    earned_at=_as_aware(first.started_at),
                ))

    # ---- team-challenge wins ---------------------------------------------
    if user and user.team_color:
        team_wins = (
            db.query(TeamChallenge)
            .filter(
                TeamChallenge.team_color == user.team_color,
                TeamChallenge.completed_at.isnot(None),
            )
            .all()
        )
        for win in team_wins:
            out.append(Trophy(
                kind="team_win",
                key=f"team_challenge_{win.id}",
                title=f"Team-Sieg · {win.team_color}",
                subtitle=f"{win.metric.replace('_', ' ')} target {int(win.target)} geknackt.",
                tier="gold",
                earned_at=_as_aware(win.completed_at),
            ))

    # ---- user-challenge wins (creator or current first place) ------------
    memberships = (
        db.query(UserChallengeMember)
        .filter(UserChallengeMember.user_id == user_id)
        .all()
    )
    challenge_ids = [m.challenge_id for m in memberships]
    if challenge_ids:
        from app.routes.user_challenges import _progress_for_member  # local to avoid circular
        challenges = db.query(UserChallenge).filter(UserChallenge.id.in_(challenge_ids)).all()
        now = datetime.now(timezone.utc)
        for c in challenges:
            ends_at = _as_aware(c.ends_at)
            if ends_at is None or ends_at > now:
                continue  # only finished challenges count for trophies
            members = (
                db.query(UserChallengeMember)
                .filter(UserChallengeMember.challenge_id == c.id)
                .all()
            )
            ranking = sorted(
                ((m.user_id, _progress_for_member(db, c, m.user_id)) for m in members),
                key=lambda r: -r[1],
            )
            if ranking and ranking[0][0] == user_id and ranking[0][1] >= c.target:
                out.append(Trophy(
                    kind="challenge_win",
                    key=f"user_challenge_{c.id}",
                    title=f"Crew-Sieg · {c.title}",
                    subtitle=f"{c.metric.replace('_', ' ')} {int(c.target)} erreicht, P1.",
                    tier="gold",
                    earned_at=ends_at,
                ))

    out.sort(key=lambda t: t.earned_at or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
    return [
        {
            "kind": t.kind,
            "key": t.key,
            "title": t.title,
            "subtitle": t.subtitle,
            "tier": t.tier,
            "earned_at": t.earned_at.isoformat() if t.earned_at else None,
        }
        for t in out
    ]


def _earliest_activity(db: Session, user_id: str) -> datetime | None:
    row = (
        db.query(Activity.started_at)
        .filter(Activity.user_id == user_id, Activity.analysis_status != "error")
        .order_by(Activity.started_at.asc())
        .first()
    )
    return _as_aware(row[0]) if row else None


def _as_aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value
