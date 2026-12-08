from __future__ import annotations

import os

import pytest
from sqlalchemy import inspect

from app.db.base import Base
from app.db.models import User
from app.db.session import SessionLocal, engine


pytestmark = pytest.mark.integration


def test_postgres_schema_smoke():
    if not os.getenv("DATABASE_URL", "").startswith("postgresql"):
        pytest.skip("Set DATABASE_URL to local Postgres to run integration tests")
    Base.metadata.create_all(bind=engine)
    inspector = inspect(engine)
    assert "zone_cells" in inspector.get_table_names()
    with SessionLocal() as db:
      db.merge(User(id="integration-user"))
      db.commit()
      assert db.get(User, "integration-user") is not None
