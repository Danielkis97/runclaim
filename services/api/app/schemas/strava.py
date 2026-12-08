from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


class StravaAuthUrlResponse(BaseModel):
    url: str
    mode: str


class StravaConnectRequest(BaseModel):
    code: str = Field(min_length=1, max_length=255)


class StravaLinkResponse(BaseModel):
    linked: bool
    athlete_id: str | None = None
    auto_push: bool = False
    expires_at: datetime | None = None
    last_pushed_activity_id: str | None = None


class StravaAutoPushRequest(BaseModel):
    enabled: bool


class StravaPushResponse(BaseModel):
    strava_activity_id: str
