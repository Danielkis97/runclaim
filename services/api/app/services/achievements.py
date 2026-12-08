"""Achievement / badge catalogue.

Statically defined badges with predicates evaluated against the user's
activity history. No `achievements` table — we compute on demand because
the catalogue is small enough and the predicates are pure functions over
data we already have.

If a future achievement needs side effects (e.g. award points), it gets
its own row; for now badges are decorative.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Callable

from sqlalchemy.orm import Session

from app.db.models import (
    Activity,
    CaptureEventModel,
    GroupCaptureCredit,
    RegionAward,
    RunGroup,
    RunGroupMember,
    SeasonAward,
    SeasonModel,
    TeamChallenge,
    User,
)

# All three leaderboard boards — used by Triple Crown predicate.
TRIPLE_CROWN_BOARDS: frozenset[str] = frozenset({"overall", "walking", "running"})


@dataclass(frozen=True)
class AchievementDef:
    key: str
    title: str
    description: str
    tier: str  # bronze / silver / gold / legendary — drives UI colour
    # UI filter category. Defaults to "general" so existing rows keep working
    # without retroactively pinning them to a new dimension.
    category: str = "general"


# ---------- catalogue ----------

CATALOG: list[AchievementDef] = [
    # distance / pace
    AchievementDef("first_run", "First Run", "Lauf abgeschlossen.", "bronze", "general"),
    AchievementDef("five_k", "5K Finisher", "Distanz 5 km in einer Aktivität.", "bronze", "distance"),
    AchievementDef("ten_k", "10K Crusher", "Distanz 10 km in einer Aktivität.", "silver", "distance"),
    AchievementDef("half_marathon", "Half Marathon", "Distanz 21,1 km in einer Aktivität.", "gold", "distance"),
    AchievementDef("marathon", "Marathon", "Distanz 42,2 km in einer Aktivität.", "legendary", "distance"),
    AchievementDef("sub_five_min_km", "Sub-5 min/km", "Pace unter 5:00 min/km in einem 5K+.", "silver", "distance"),
    AchievementDef("sub_four_min_km", "Sub-4 min/km", "Pace unter 4:00 min/km in einem 5K+.", "gold", "distance"),
    AchievementDef("century_lifetime", "Century Runner", "Lifetime-Distanz 100 km.", "silver", "distance"),
    AchievementDef("thousand_lifetime", "Marathon Mind", "Lifetime-Distanz 1 000 km.", "legendary", "distance"),
    AchievementDef("quintuple_century", "Endurance Beast", "Lifetime-Distanz 5 000 km.", "legendary", "distance"),
    # streaks
    AchievementDef("streak_seven", "Week Streak", "7 Tage in Folge gelaufen.", "silver", "streak"),
    AchievementDef("streak_thirty", "Month Streak", "30 Tage in Folge gelaufen.", "gold", "streak"),
    # capture
    AchievementDef("first_capture", "First Capture", "Erste Zelle erobert.", "bronze", "capture"),
    AchievementDef("ten_captures", "Land Grabber", "10 Capture-Events.", "silver", "capture"),
    AchievementDef("fifty_captures", "Territory King", "50 Capture-Events.", "gold", "capture"),
    # touch-capture
    AchievementDef("first_touch_capture", "First Touch", "Erste Touch-Capture.", "bronze", "touch"),
    AchievementDef("touch_master", "Touch Master", "50 Touch-Captures.", "silver", "touch"),
    AchievementDef("touch_legend", "Touch Legend", "200 Touch-Captures.", "gold", "touch"),
    # team
    AchievementDef("team_picker", "Team Picked", "Team-Farbe gewählt.", "bronze", "team"),
    AchievementDef("team_century", "Team Centurion", "100 km im aktuellen Team gelaufen.", "silver", "team"),
    AchievementDef("team_champion", "Team Champion", "Eigenes Team hat eine Wochen-Challenge geknackt.", "gold", "team"),
    # region
    AchievementDef("local_hero", "Local Hero", "Capture in deinem Bundesland.", "bronze", "region"),
    AchievementDef("explorer_5", "Explorer", "Capture in 5 verschiedenen Bundesländern / Ländern.", "silver", "region"),
    AchievementDef("explorer_10", "Globetrotter", "Capture in 10 verschiedenen Regionen.", "gold", "region"),
    # group
    AchievementDef("first_group_run", "First Crew Run", "Erster Run in einer Gruppe.", "bronze", "group"),
    AchievementDef("crew_runner", "Crew Regular", "10 Group-Runs abgeschlossen.", "silver", "group"),
    AchievementDef("co_capture_50", "Crew Captor", "50 Co-Captures via Joint-Credit.", "silver", "group"),
    # prestige (from SeasonAward snapshots)
    AchievementDef("first_title", "Erster Titel", "Erste Saison-Auszeichnung erhalten.", "bronze", "prestige"),
    AchievementDef("monthly_champion", "Monats-Champion", "Eine Monats-Season auf Platz 1 beendet.", "gold", "prestige"),
    AchievementDef("podium_regular", "Podium-Stammgast", "3 Podiumsplätze (Top 3) gesammelt.", "silver", "prestige"),
    AchievementDef("prestige_collector", "Prestige-Sammler", "10 Saison-Auszeichnungen gesammelt.", "silver", "prestige"),
    AchievementDef("triple_crown", "Triple Crown", "In einer Season auf allen 3 Boards platziert.", "legendary", "prestige"),
    AchievementDef("hattrick", "Hattrick", "In 3 Monaten in Folge ausgezeichnet.", "gold", "prestige"),
    AchievementDef("title_defender", "Titelverteidiger", "Champion auf demselben Board in 2 Monaten in Folge.", "legendary", "prestige"),
    AchievementDef("bundesland_held", "Bundesland-Held", "Mind. 1 Bundesland-Titel geholt.", "bronze", "prestige"),
    AchievementDef("bundesland_collector", "Bundesland-Sammler", "3 Bundesland-Titel gesammelt.", "silver", "prestige"),
    AchievementDef("bundesland_dynasty", "Bundesland-Dynastie", "3 Monate in Folge Bundesland-Champion.", "legendary", "prestige"),
]

CATALOG_BY_KEY: dict[str, AchievementDef] = {a.key: a for a in CATALOG}


# ---------- predicates ----------


def _predicates(db: Session, user_id: str) -> dict[str, Callable[[], bool]]:
    """Lazy evaluation: every entity is loaded at most once per call via a
    cached closure. Adding a new predicate that uses an already-cached
    entity costs nothing; new entities need their own closure following the
    same pattern."""
    activities: list[Activity] | None = None
    captures: list[CaptureEventModel] | None = None
    capture_activities: dict[str, Activity] | None = None
    user_obj: User | None = None
    group_memberships: list[RunGroupMember] | None = None
    co_credits_count: int | None = None
    team_champion_flag: bool | None = None
    award_rows_cache: list[tuple[str, str, int, int, int]] | None = None
    region_award_rows_cache: list[tuple[int, int]] | None = None

    def _region_award_rows() -> list[tuple[int, int]]:
        nonlocal region_award_rows_cache
        if region_award_rows_cache is None:
            rows = (
                db.query(RegionAward.period_start)
                .filter(RegionAward.user_id == user_id)
                .order_by(RegionAward.period_start.asc())
                .all()
            )
            region_award_rows_cache = [(r[0].year, r[0].month) for r in rows]
        return region_award_rows_cache

    def _award_rows() -> list[tuple[str, str, int, int, int]]:
        nonlocal award_rows_cache
        if award_rows_cache is None:
            rows = (
                db.query(SeasonAward, SeasonModel.starts_at)
                .join(SeasonModel, SeasonModel.id == SeasonAward.season_id)
                .filter(SeasonAward.user_id == user_id)
                .order_by(SeasonModel.starts_at.asc(), SeasonAward.leaderboard_type.asc())
                .all()
            )
            award_rows_cache = [(a.tier, a.leaderboard_type, a.season_id, s.year, s.month) for a, s in rows]
        return award_rows_cache

    def _activities() -> list[Activity]:
        nonlocal activities
        if activities is None:
            activities = (
                db.query(Activity)
                .filter(Activity.user_id == user_id, Activity.analysis_status != "error")
                .all()
            )
        return activities

    def _captures() -> list[CaptureEventModel]:
        nonlocal captures
        if captures is None:
            captures = db.query(CaptureEventModel).filter(CaptureEventModel.user_id == user_id).all()
        return captures

    def _capture_activities() -> dict[str, Activity]:
        """Parent activities of the user's captures, bulk-loaded once and keyed
        by id. Predicates that need a capture's region_code (which lives on the
        activity, not the capture) look it up here instead of issuing one
        db.get(Activity, …) per capture — an N+1 over the user's whole history."""
        nonlocal capture_activities
        if capture_activities is None:
            ids = {c.activity_id for c in _captures()}
            capture_activities = (
                {a.id: a for a in db.query(Activity).filter(Activity.id.in_(ids)).all()}
                if ids else {}
            )
        return capture_activities

    def _user() -> User | None:
        nonlocal user_obj
        if user_obj is None:
            user_obj = db.get(User, user_id)
        return user_obj

    def _group_memberships() -> list[RunGroupMember]:
        nonlocal group_memberships
        if group_memberships is None:
            group_memberships = (
                db.query(RunGroupMember).filter(RunGroupMember.user_id == user_id).all()
            )
        return group_memberships

    def _co_credits() -> int:
        nonlocal co_credits_count
        if co_credits_count is None:
            co_credits_count = (
                db.query(GroupCaptureCredit).filter(GroupCaptureCredit.co_user_id == user_id).count()
            )
        return co_credits_count

    def _max_distance() -> float:
        return max((a.distance_m or 0 for a in _activities()), default=0.0)

    def _has_capture() -> bool:
        return len(_captures()) > 0

    def _lifetime_distance() -> float:
        return sum(a.distance_m or 0 for a in _activities())

    def _pace_at_least_better_than(seconds: float) -> bool:
        for a in _activities():
            if (a.distance_m or 0) >= 5_000 and 0 < (a.avg_pace_sec_km or 0) < seconds:
                return True
        return False

    def _streak_at_least(days: int) -> bool:
        from app.services.fitness import streak as compute_streak
        return compute_streak(db, user_id).longest_days >= days

    def _touch_capture_count() -> int:
        return sum(1 for c in _captures() if c.capture_mode == "touch")

    def _team_distance_m() -> float:
        user = _user()
        if user is None or not user.team_color:
            return 0.0
        return sum(a.distance_m or 0 for a in _activities())

    def _local_hero() -> bool:
        user = _user()
        if user is None or not user.region_code:
            return False
        # Did the user capture any cell in an activity tagged with their
        # current region? We need the JOIN — capture_events.h3_cell_id doesn't
        # carry region, but the parent activity does.
        activities_by_id = _capture_activities()
        for capture in _captures():
            activity = activities_by_id.get(capture.activity_id)
            if activity is not None and activity.region_code == user.region_code:
                return True
        return False

    def _distinct_capture_regions() -> int:
        regions: set[str] = set()
        activities_by_id = _capture_activities()
        for capture in _captures():
            activity = activities_by_id.get(capture.activity_id)
            if activity is not None and activity.region_code:
                regions.add(activity.region_code)
        return len(regions)

    def _group_runs_count() -> int:
        # A "group run" = the user had an activity that fell inside one of
        # their group memberships' active window. Membership window =
        # joined_at .. (left_at or +∞), group must have been active during
        # that time.
        memberships = _group_memberships()
        if not memberships:
            return 0
        group_ids = list({m.group_id for m in memberships})
        groups = {g.id: g for g in db.query(RunGroup).filter(RunGroup.id.in_(group_ids)).all()}
        count = 0
        for activity in _activities():
            if activity.started_at is None:
                continue
            for m in memberships:
                group = groups.get(m.group_id)
                if group is None or group.started_at is None:
                    continue
                ended = group.ended_at or activity.started_at
                left = m.left_at
                if activity.started_at >= group.started_at and activity.started_at <= ended:
                    if left is None or activity.started_at <= left:
                        count += 1
                        break  # don't double-count per group overlap
        return count

    def _team_champion() -> bool:
        nonlocal team_champion_flag
        if team_champion_flag is not None:
            return team_champion_flag
        user = _user()
        if user is None or not user.team_color:
            team_champion_flag = False
            return False
        team_champion_flag = (
            db.query(TeamChallenge)
            .filter(
                TeamChallenge.team_color == user.team_color,
                TeamChallenge.completed_at.isnot(None),
            )
            .first()
            is not None
        )
        return team_champion_flag

    def _triple_crown() -> bool:
        by_season: dict[int, set[str]] = {}
        for _t, board, season_id, _y, _m in _award_rows():
            by_season.setdefault(season_id, set()).add(board)
        return any(TRIPLE_CROWN_BOARDS <= boards for boards in by_season.values())

    def _title_defender() -> bool:
        by_board: dict[str, set[tuple[int, int]]] = {}
        for tier, board, _sid, y, m in _award_rows():
            if tier == "champion":
                by_board.setdefault(board, set()).add((y, m))
        return any(_longest_consecutive_months(months) >= 2 for months in by_board.values())

    return {
        # distance / pace
        "first_run": lambda: len(_activities()) >= 1,
        "five_k": lambda: _max_distance() >= 5_000,
        "ten_k": lambda: _max_distance() >= 10_000,
        "half_marathon": lambda: _max_distance() >= 21_097.5,
        "marathon": lambda: _max_distance() >= 42_195.0,
        "sub_five_min_km": lambda: _pace_at_least_better_than(300),
        "sub_four_min_km": lambda: _pace_at_least_better_than(240),
        "century_lifetime": lambda: _lifetime_distance() >= 100_000,
        "thousand_lifetime": lambda: _lifetime_distance() >= 1_000_000,
        "quintuple_century": lambda: _lifetime_distance() >= 5_000_000,
        # streaks
        "streak_seven": lambda: _streak_at_least(7),
        "streak_thirty": lambda: _streak_at_least(30),
        # capture
        "first_capture": _has_capture,
        "ten_captures": lambda: len(_captures()) >= 10,
        "fifty_captures": lambda: len(_captures()) >= 50,
        # touch
        "first_touch_capture": lambda: _touch_capture_count() >= 1,
        "touch_master": lambda: _touch_capture_count() >= 50,
        "touch_legend": lambda: _touch_capture_count() >= 200,
        # team
        "team_picker": lambda: _user() is not None and bool(_user().team_color),
        "team_century": lambda: _team_distance_m() >= 100_000,
        "team_champion": _team_champion,
        # region
        "local_hero": _local_hero,
        "explorer_5": lambda: _distinct_capture_regions() >= 5,
        "explorer_10": lambda: _distinct_capture_regions() >= 10,
        # group
        "first_group_run": lambda: _group_runs_count() >= 1,
        "crew_runner": lambda: _group_runs_count() >= 10,
        "co_capture_50": lambda: _co_credits() >= 50,
        # prestige
        "first_title": lambda: len(_award_rows()) >= 1,
        "monthly_champion": lambda: any(t == "champion" for t, *_ in _award_rows()),
        "podium_regular": lambda: sum(1 for t, *_ in _award_rows() if t in ("champion", "podium")) >= 3,
        "prestige_collector": lambda: len(_award_rows()) >= 10,
        "triple_crown": _triple_crown,
        "hattrick": lambda: _longest_consecutive_months({(y, m) for *_, y, m in _award_rows()}) >= 3,
        "title_defender": _title_defender,
        # bundesland prestige
        "bundesland_held": lambda: len(_region_award_rows()) >= 1,
        "bundesland_collector": lambda: len(_region_award_rows()) >= 3,
        "bundesland_dynasty": lambda: _longest_consecutive_months(set(_region_award_rows())) >= 3,
    }


def _longest_consecutive_months(months: set[tuple[int, int]]) -> int:
    """Longest run of consecutive calendar months in a set of (year, month).
    Maps each month to year*12+(month-1) so Dec->Jan are adjacent."""
    if not months:
        return 0
    idx = sorted({y * 12 + (m - 1) for (y, m) in months})
    best = run = 1
    for i in range(1, len(idx)):
        run = run + 1 if idx[i] == idx[i - 1] + 1 else 1
        if run > best:
            best = run
    return best


def unlocked_keys(db: Session, user_id: str) -> set[str]:
    predicates = _predicates(db, user_id)
    return {key for key, predicate in predicates.items() if predicate()}


# Numeric progress targets for badges that have a meaningful "X / Y" counter.
# Boolean predicates (first_run, team_picker, sub_*min/km pace, local_hero,
# team_champion) are intentionally omitted — they're 0/1, no progress bar.
_PROGRESS_TARGETS: dict[str, float] = {
    # distance — single longest run, in metres
    "five_k": 5_000,
    "ten_k": 10_000,
    "half_marathon": 21_097.5,
    "marathon": 42_195.0,
    # lifetime distance, in metres
    "century_lifetime": 100_000,
    "thousand_lifetime": 1_000_000,
    "quintuple_century": 5_000_000,
    # streaks
    "streak_seven": 7,
    "streak_thirty": 30,
    # capture counts
    "ten_captures": 10,
    "fifty_captures": 50,
    # touch counts
    "touch_master": 50,
    "touch_legend": 200,
    # team
    "team_century": 100_000,
    # region
    "explorer_5": 5,
    "explorer_10": 10,
    # group
    "crew_runner": 10,
    "co_capture_50": 50,
    # prestige
    "podium_regular": 3,
    "prestige_collector": 10,
    # bundesland prestige
    "bundesland_collector": 3,
}


def _progress_for(db: Session, user_id: str) -> dict[str, tuple[float, float]]:
    """Returns current/target for badges in _PROGRESS_TARGETS. Reuses the
    same query patterns as _predicates but skips the closure cache — this
    function is called once per request alongside the predicate eval, so
    sharing a cache would just complicate the API for no measurable gain."""
    from app.services.fitness import streak as compute_streak

    activities = (
        db.query(Activity)
        .filter(Activity.user_id == user_id, Activity.analysis_status != "error")
        .all()
    )
    captures = db.query(CaptureEventModel).filter(CaptureEventModel.user_id == user_id).all()
    user = db.get(User, user_id)
    max_distance = max((a.distance_m or 0 for a in activities), default=0.0)
    lifetime = sum(a.distance_m or 0 for a in activities)
    capture_count = len(captures)
    touch_count = sum(1 for c in captures if c.capture_mode == "touch")
    streak_obj = compute_streak(db, user_id)
    # Bulk-load the captures' parent activities once (region_code lives on the
    # activity). The old code issued up to THREE db.get(Activity, …) per capture.
    capture_activity_ids = {c.activity_id for c in captures}
    capture_activities = (
        {a.id: a for a in db.query(Activity).filter(Activity.id.in_(capture_activity_ids)).all()}
        if capture_activity_ids else {}
    )
    distinct_regions = len({
        a.region_code
        for c in captures
        if (a := capture_activities.get(c.activity_id)) is not None and a.region_code
    })
    co_credits = (
        db.query(GroupCaptureCredit).filter(GroupCaptureCredit.co_user_id == user_id).count()
    )
    team_distance = lifetime if (user and user.team_color) else 0.0

    raw: dict[str, float] = {
        "five_k": max_distance,
        "ten_k": max_distance,
        "half_marathon": max_distance,
        "marathon": max_distance,
        "century_lifetime": lifetime,
        "thousand_lifetime": lifetime,
        "quintuple_century": lifetime,
        "streak_seven": streak_obj.longest_days,
        "streak_thirty": streak_obj.longest_days,
        "ten_captures": capture_count,
        "fifty_captures": capture_count,
        "touch_master": touch_count,
        "touch_legend": touch_count,
        "team_century": team_distance,
        "explorer_5": distinct_regions,
        "explorer_10": distinct_regions,
        "crew_runner": 0,  # filled below — needs group-overlap math
        "co_capture_50": co_credits,
    }

    # crew_runner reuses the _predicates() group-runs math via a one-shot
    # closure. Cheap: same query the predicate already runs.
    crew_count = 0
    memberships = (
        db.query(RunGroupMember).filter(RunGroupMember.user_id == user_id).all()
    )
    if memberships:
        group_ids = list({m.group_id for m in memberships})
        groups = {g.id: g for g in db.query(RunGroup).filter(RunGroup.id.in_(group_ids)).all()}
        for activity in activities:
            if activity.started_at is None:
                continue
            for m in memberships:
                group = groups.get(m.group_id)
                if group is None or group.started_at is None:
                    continue
                ended = group.ended_at or activity.started_at
                left = m.left_at
                if (
                    activity.started_at >= group.started_at
                    and activity.started_at <= ended
                    and (left is None or activity.started_at <= left)
                ):
                    crew_count += 1
                    break
    raw["crew_runner"] = crew_count

    season_awards = db.query(SeasonAward).filter(SeasonAward.user_id == user_id).all()
    prestige_total = len(season_awards)
    podium_or_better = sum(1 for a in season_awards if a.tier in ("champion", "podium"))
    raw["podium_regular"] = podium_or_better
    raw["prestige_collector"] = prestige_total

    region_awards = db.query(RegionAward).filter(RegionAward.user_id == user_id).all()
    raw["bundesland_collector"] = len(region_awards)

    return {key: (min(raw[key], target), target) for key, target in _PROGRESS_TARGETS.items()}


def list_for_user(db: Session, user_id: str) -> list[dict]:
    unlocked = unlocked_keys(db, user_id)
    progress = _progress_for(db, user_id)
    return [
        {
            "key": a.key,
            "title": a.title,
            "description": a.description,
            "tier": a.tier,
            "category": a.category,
            "unlocked": a.key in unlocked,
            "progress": (
                {"current": progress[a.key][0], "target": progress[a.key][1]}
                if a.key in progress
                else None
            ),
        }
        for a in CATALOG
    ]


def newly_unlocked_after_activity(db: Session, user_id: str, before_unlocked: set[str]) -> list[AchievementDef]:
    """After saving a new activity, compute which achievements just flipped
    from locked → unlocked so the UI can show a celebration."""
    after = unlocked_keys(db, user_id)
    diff = after - before_unlocked
    return [CATALOG_BY_KEY[k] for k in diff if k in CATALOG_BY_KEY]
