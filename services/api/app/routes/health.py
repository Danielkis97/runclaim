from __future__ import annotations

import os

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core import config
from app.db.session import DATABASE_URL, get_db

router = APIRouter()


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "runclaim-api"}


@router.get("/health/deep")
def deep_health(db: Session = Depends(get_db)) -> dict[str, object]:
    database = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        database = "error"
    jwt_secret = os.getenv("JWT_SECRET", config.JWT_SECRET)
    return {
        "status": "ok" if database == "ok" else "degraded",
        "service": "runclaim-api",
        "database": database,
        "database_url": "configured" if bool(DATABASE_URL) else "missing",
        "auth": "configured" if jwt_secret != "dev-change-me" else "development_default",
        "dev_user_fallback": os.getenv("ALLOW_DEV_USER_FALLBACK", str(config.ALLOW_DEV_USER_FALLBACK)).lower() == "true",
    }
