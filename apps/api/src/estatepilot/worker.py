from datetime import UTC, datetime

from celery import Celery
from sqlalchemy.orm import Session

from estatepilot.automation import Schedule, SimulatorWhatsAppProvider, dispatch
from estatepilot.db import engine

app = Celery("estatepilot", broker=Schedule().redis_url)
app.conf.update(
    task_default_queue="estatepilot",
    beat_schedule={"due": {"task": "estatepilot.dispatch", "schedule": 30.0}},
)


@app.task(name="estatepilot.dispatch", ignore_result=True)
def tick():
    with Session(engine()) as db:
        return dispatch(db, Schedule(), datetime.now(UTC), SimulatorWhatsAppProvider())
