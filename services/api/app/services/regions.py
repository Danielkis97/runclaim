"""ISO-3166-2 region detection from GPS coordinates.

Uses a tiny bounding-box table — accurate enough for a tournament feature
(the user is competing for "more cells per km" within their region, and
border ambiguity at the bbox level is acceptable). For the production
version this should be replaced with a proper point-in-polygon lookup
against a GADM/Natural Earth dataset.

The table covers Germany's 16 Bundesländer plus a small set of neighbouring
countries so first-time non-German users still land in a region instead of
``None``. We deliberately keep the boxes generous and let the first match
win — the implication is that border cities like Aachen may sometimes be
classified as Belgium rather than NRW, which is fine for an MVP and gets
corrected the moment we ship real polygons.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.db.models import User, now_utc


@dataclass(frozen=True)
class Region:
    code: str           # ISO-3166-2 region code
    name: str           # human-friendly name (German)
    min_lat: float
    max_lat: float
    min_lng: float
    max_lng: float


# Germany's 16 Bundesländer. Order matters when boxes overlap — smaller /
# more specific regions are listed first so they win the linear lookup.
GERMAN_BUNDESLAENDER: list[Region] = [
    Region("DE-HB", "Bremen",                       53.00, 53.61, 8.45, 8.99),
    Region("DE-HH", "Hamburg",                      53.39, 53.75, 9.74, 10.32),
    Region("DE-BE", "Berlin",                       52.34, 52.68, 13.09, 13.76),
    Region("DE-SL", "Saarland",                     49.11, 49.64, 6.36, 7.41),
    Region("DE-TH", "Thüringen",                    50.20, 51.65, 9.88, 12.65),
    Region("DE-SN", "Sachsen",                      50.18, 51.69, 11.87, 15.04),
    Region("DE-ST", "Sachsen-Anhalt",               50.93, 53.04, 10.56, 13.18),
    Region("DE-MV", "Mecklenburg-Vorpommern",       53.10, 54.69, 10.59, 14.41),
    Region("DE-BB", "Brandenburg",                  51.36, 53.56, 11.27, 14.77),
    Region("DE-SH", "Schleswig-Holstein",           53.36, 55.06, 7.87, 11.31),
    Region("DE-NI", "Niedersachsen",                51.30, 53.89, 6.65, 11.59),
    Region("DE-HE", "Hessen",                       49.40, 51.66, 7.77, 10.24),
    Region("DE-RP", "Rheinland-Pfalz",              48.97, 50.94, 6.11, 8.51),
    Region("DE-BW", "Baden-Württemberg",            47.53, 49.79, 7.51, 10.49),
    Region("DE-NW", "Nordrhein-Westfalen",          50.32, 52.53, 5.86, 9.46),
    Region("DE-BY", "Bayern",                       47.27, 50.57, 8.97, 13.84),
]

# Coarse country boxes for users outside Germany — picks a country code
# rather than a region. Returned as e.g. "AT", "CH" without a subdivision.
COUNTRIES: list[Region] = [
    Region("AT", "Österreich", 46.37, 49.02, 9.53, 17.16),
    Region("CH", "Schweiz",    45.82, 47.81, 5.96, 10.49),
    Region("NL", "Niederlande", 50.75, 53.51, 3.36, 7.23),
    Region("BE", "Belgien",    49.49, 51.50, 2.55, 6.41),
    Region("LU", "Luxemburg",  49.45, 50.18, 5.74, 6.53),
    Region("PL", "Polen",      49.00, 54.84, 14.12, 24.15),
    Region("CZ", "Tschechien", 48.55, 51.06, 12.09, 18.86),
    Region("DK", "Dänemark",   54.56, 57.75, 8.07, 12.69),
]


def detect_region(lat: float, lng: float) -> str | None:
    """Returns an ISO-3166-2 region code or a country code, or None if the
    point doesn't fall in any tracked region."""
    for region in GERMAN_BUNDESLAENDER:
        if region.min_lat <= lat <= region.max_lat and region.min_lng <= lng <= region.max_lng:
            return region.code
    for region in COUNTRIES:
        if region.min_lat <= lat <= region.max_lat and region.min_lng <= lng <= region.max_lng:
            return region.code
    return None


def region_name(code: str) -> str:
    """Returns the human-friendly name for a region code, falling back to the
    code itself if unknown."""
    for region in GERMAN_BUNDESLAENDER + COUNTRIES:
        if region.code == code:
            return region.name
    return code


REGION_CHANGE_COOLDOWN = timedelta(days=14)


def known_region_codes() -> set[str]:
    """All assignable home-region codes (16 Bundesländer + neighbour countries)."""
    return {r.code for r in GERMAN_BUNDESLAENDER + COUNTRIES}


def assign_home_region(user: User, code: str) -> None:
    """Set the user's home Bundesland, enforcing the change cooldown. First set
    (region_code currently None) is free; a later change inside the 14-day window
    raises 429. Invalid code raises 400. Clearing is handled by the caller."""
    normalised = (code or "").strip()
    if normalised not in known_region_codes():
        raise HTTPException(status_code=400, detail="invalid_region")
    if user.region_code == normalised:
        return
    if user.region_code_changed_at is not None:
        elapsed = _utc(now_utc()) - _utc(user.region_code_changed_at)
        if elapsed < REGION_CHANGE_COOLDOWN:
            seconds_left = int((REGION_CHANGE_COOLDOWN - elapsed).total_seconds())
            raise HTTPException(
                status_code=429,
                detail={
                    "error": "region_change_cooldown",
                    "seconds_remaining": seconds_left,
                    "next_change_after": (_utc(user.region_code_changed_at) + REGION_CHANGE_COOLDOWN).isoformat(),
                },
            )
    user.region_code = normalised
    user.region_code_changed_at = now_utc()


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
