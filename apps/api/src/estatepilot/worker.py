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
        return dispatch(db, Schedule(), None, SimulatorWhatsAppProvider())


app.conf.beat_schedule["documents"] = {
    "task": "estatepilot.index",
    "schedule": 10.0,
    "options": {"queue": "estatepilot.documents", "expires": 10},
}


@app.task(name="estatepilot.index", ignore_result=True)
def index_next():
    from estatepilot.ingest import consume

    with Session(engine()) as db:
        return consume(db)
