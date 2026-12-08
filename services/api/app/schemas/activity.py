from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from app.core.types import ActivityType


class MobileGpsPoint(BaseModel):
    # Bound + finiteness-check coordinates at the API boundary. Without this a
    # client could submit NaN / inf (which crashed h3 / shapely with an
    # unhandled 500) or out-of-range values (h3 longitude-wraps 190° to a cell
    # the user never visited, defeating claim-integrity). ge/le rejects NaN and
    # ±inf too, since those comparisons are always False.
    lat: float = Field(ge=-90.0, le=90.0)
    lng: float = Field(ge=-180.0, le=180.0)
    timestamp: datetime
    accuracy_m: float | None = None
    altitude_m: float | None = None
    speed_mps: float | None = None
    heading: float | None = None
    provider: str | None = None


class AnalyzeActivityRequest(BaseModel):
    # Bounded so a client can't poison the Activity primary key (id becomes part
    # of "{user_id}:{id}") with a multi-MB string. 80 matches
    # LivePosition.activity_id and is ample for UUID / client ids.
    id: str = Field(min_length=1, max_length=80)
    user_id: str | None = None
    type: ActivityType
    started_at: datetime
    ended_at: datetime | None = None
    duration_seconds: float = Field(ge=0)
    moving_duration_seconds: float | None = Field(default=None, ge=0)
    distance_m: float = Field(ge=0)
    avg_speed_kmh: float = Field(ge=0)
    max_speed_kmh: float = Field(ge=0)
    avg_pace_sec_km: float = Field(ge=0)
    pause_ratio: float | None = None
    gps_quality_estimate: float | None = None
    # Upper-bounded to prevent a single request from allocating gigabytes of GPS
    # points (memory-exhaustion DoS). No lower bound here — the analyze handler
    # already returns a graceful "error" status for runs with < 4 points. 10k
    # covers a multi-hour run even at a high sampling rate.
    points: list[MobileGpsPoint] = Field(max_length=10000)
