import os

import pytest
from estatepilot.db import engine
from estatepilot.models import Lead, Project, Unit
from estatepilot.seed import DemoSettings, seed
from sqlalchemy import select, text
from sqlalchemy.orm import Session


@pytest.mark.skipif(os.getenv("DB_TESTS") != "1", reason="requires migrated demo database")
def test_demo():
    with Session(engine()) as db:
        assert db.scalar(text("SELECT '[1,2]'::vector <-> '[4,6]'::vector")) == 5
        assert not seed(db, DemoSettings())
        for model in (Lead, Unit, Project):
            assert db.scalar(select(model).where(model.is_demo)) is not None
