from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.services.rate_limit import limiter

# Sentry is opt-in via SENTRY_DSN; without it the SDK is a no-op import. We
# init before the FastAPI app is constructed so the SDK's auto-instrumentation
# (ASGI middleware, exception capture) attaches cleanly. traces_sample_rate
# defaults to 0 so an accidentally-set DSN doesn't pay for performance traces.
_sentry_dsn = os.getenv("SENTRY_DSN")
if _sentry_dsn:
    import sentry_sdk

    sentry_sdk.init(
        dsn=_sentry_dsn,
        environment=os.getenv("SENTRY_ENVIRONMENT", "production"),
        release=os.getenv("SENTRY_RELEASE"),
        traces_sample_rate=float(os.getenv("SENTRY_TRACES_SAMPLE_RATE", "0") or 0),
        send_default_pii=False,
    )
from app.routes.activities import router as activities_router
from app.routes.activity_tags import router as activity_tags_router
from app.routes.auth import router as auth_router
from app.routes.data_export import router as data_export_router
from app.routes.fitness import router as fitness_router
from app.routes.friends import router as friends_router
from app.routes.health import router as health_router
from app.routes.internal import router as internal_router
from app.routes.kudos import router as kudos_router
from app.routes.planner import router as planner_router
from app.routes.user_challenges import router as user_challenges_router
from app.routes.notifications import router as notifications_router
from app.routes.leaderboards import router as leaderboards_router
from app.routes.map import router as map_router
from app.routes.privacy_zones import router as privacy_router
from app.routes.groups import router as groups_router
from app.routes.moderation import router as moderation_router
from app.routes.regions import router as regions_router
from app.routes.rivals import router as rivals_router
from app.routes.saved_routes import router as saved_routes_router
from app.routes.spectate import router as spectate_router
from app.routes.stats import router as stats_router
from app.routes.strava import router as strava_router
from app.routes.teams import router as teams_router
from app.routes.users import router as users_router
from app.core.config import assert_production_safe


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Fail-hard on insecure production config before serving any request.
    assert_production_safe()
    yield


app = FastAPI(title="RunClaim API", version="0.1.0", lifespan=lifespan)

# In-memory rate limiter — fine for a single-node deployment. For multi-node
# we'd point limits at Redis via the same library. The limiter instance lives
# in services/rate_limit.py so individual routes can import it without a
# circular dep on main.
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8082", "http://127.0.0.1:8082", "http://localhost:19006", "http://127.0.0.1:19006"],
    allow_origin_regex=r"^exp://.*$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(auth_router)
app.include_router(activities_router)
app.include_router(map_router)
app.include_router(leaderboards_router)
app.include_router(users_router)
app.include_router(privacy_router)
app.include_router(data_export_router)
app.include_router(fitness_router)
app.include_router(notifications_router)
app.include_router(friends_router)
app.include_router(kudos_router)
app.include_router(strava_router)
app.include_router(regions_router)
app.include_router(rivals_router)
app.include_router(teams_router)
app.include_router(stats_router)
app.include_router(spectate_router)
app.include_router(moderation_router)
app.include_router(saved_routes_router)
app.include_router(activity_tags_router)
app.include_router(groups_router)
app.include_router(internal_router)
app.include_router(planner_router)
app.include_router(user_challenges_router)
