import os
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from threading import Event
from uuid import uuid4

import pytest
from estatepilot.automation import Schedule, SimulatorWhatsAppProvider, cancel, dispatch, open_now
from estatepilot.db import engine
from estatepilot.models import Lead, Message, Sequence, Task, User
from sqlalchemy import func, select
from sqlalchemy.orm import Session

isolated = pytest.mark.skipif(
    os.getenv("ISOLATED_DB") != "1", reason="disposable postgres and redis required"
)
now = datetime(2030, 1, 7, 10, tzinfo=UTC)


def schedule(**options):
    return Schedule(
        database_url="unused",
        working_timezone="UTC",
        automation_enabled=True,
        whatsapp_mode="simulator",
        **options,
    )


def test_calendar():
    cfg = schedule(working_days={0})
    assert not open_now(cfg, now.replace(hour=8, minute=59))
    assert open_now(cfg, now.replace(hour=9))
    assert open_now(cfg, now.replace(hour=18, minute=59))
    assert not open_now(cfg, now.replace(hour=19))
    assert not open_now(cfg, now + timedelta(days=1))
    cfg.working_timezone = "Asia/Kolkata"
    assert open_now(cfg, now.replace(hour=3, minute=30))
    assert not open_now(cfg, now.replace(hour=13, minute=30))


def setup_tasks(count=1, due=now):
    with Session(engine()) as db:
        lead = Lead(
            owner_id=db.scalar(select(User.id).where(User.role == "salesperson")),
            name="Synthetic scheduler",
            source="test",
            requirements="",
            consent_at=due,
        )
        plan = Sequence(name=uuid4().hex, steps=[], enabled=True)
        db.add_all([lead, plan])
        db.flush()
        for i in range(count):
            db.add(
                Task(
                    lead_id=lead.id,
                    sequence_id=plan.id,
                    body="Demo",
                    dedupe=uuid4().hex,
                    due=due,
                    channel="whatsapp",
                    step_index=i,
                )
            )
        db.commit()
        return lead.id


def sweep(at=now, sender=None):
    with Session(engine()) as db:
        return dispatch(db, schedule(), at, sender or SimulatorWhatsAppProvider())


def states(key):
    with Session(engine()) as db:
        return db.execute(
            select(Task.status, Task.attempts).where(Task.lead_id == key).order_by(Task.step_index)
        ).all()


@isolated
def test_retries_and_terminal_failure():
    class Broken(SimulatorWhatsAppProvider):
        def send(self, db, task):
            super().send(db, task)
            db.flush()
            raise TimeoutError

    key = setup_tasks(2)
    for minute, attempt in [(0, 1), (1, 1), (2, 2), (5, 2), (6, 3)]:
        assert sweep(now + timedelta(minutes=minute), Broken()) == 0
        assert states(key)[0][1] == attempt
    assert states(key) == [("failed", 3), ("cancelled", 0)]
    with Session(engine()) as db:
        assert not db.scalar(select(Message).where(Message.lead_id == key))


@isolated
def test_overlapping_workers():
    entered = Event()
    release = Event()

    class Slow(SimulatorWhatsAppProvider):
        def send(self, db, task):
            entered.set()
            assert release.wait(8)
            return super().send(db, task)

    key = setup_tasks()
    with ThreadPoolExecutor(2) as pool:
        first = pool.submit(sweep, now, Slow())
        try:
            assert entered.wait(5)
            assert pool.submit(sweep).result(timeout=4) == 0
        finally:
            release.set()
        assert first.result() == 1
    assert states(key) == [("simulated", 1)]


@isolated
def test_concurrent_stop():
    key = setup_tasks()
    with Session(engine()) as db:
        lead = db.get(Lead, key, with_for_update=True)
        lead.opted_out = True
        cancel(db, key)
        assert sweep() == 0
        db.commit()
    assert sweep() == 0
    assert states(key) == [("cancelled", 0)]


@isolated
def test_beat_redis_worker(monkeypatch):
    from celery.beat import Scheduler
    from celery.contrib.testing.worker import start_worker
    from estatepilot.worker import app

    monkeypatch.setenv("AUTOMATION_ENABLED", "true")
    monkeypatch.setenv("OPENING_HOUR", "0")
    monkeypatch.setenv("CLOSING_HOUR", "24")
    monkeypatch.setenv("WORKING_DAYS", "[0,1,2,3,4,5,6]")
    key = setup_tasks(due=datetime.now(UTC) - timedelta(seconds=5))
    assert app.conf.beat_schedule["due"]["schedule"] == 30
    with start_worker(
        app,
        perform_ping_check=False,
        pool="solo",
        queues=["estatepilot"],
        loglevel="INFO",
        shutdown_timeout=15,
    ):
        scheduler = Scheduler(app=app)
        entry = scheduler.schedule["due"]
        assert entry.is_due().is_due is False
        entry.last_run_at = app.now() - timedelta(seconds=31)
        scheduler.tick()
        try:
            for _ in range(100):
                if states(key) == [("simulated", 1)]:
                    break
                time.sleep(0.1)
            assert states(key) == [("simulated", 1)]
            with Session(engine()) as db:
                assert (
                    db.scalar(
                        select(func.count()).select_from(Message).where(Message.lead_id == key)
                    )
                    == 1
                )
        finally:
            scheduler.close()


@isolated
def test_document_worker():
    from celery.contrib.testing.worker import start_worker
    from estatepilot.knowledge import queue
    from estatepilot.models import Chunk, Document, Project
    from estatepilot.worker import app, index_next
    from fpdf import FPDF

    pdf = FPDF()
    pdf.set_font("Helvetica", size=12)
    for page in range(15):
        pdf.add_page()
        pdf.cell(text=f"Demo walking path number {page} around the garden")
    with Session(engine()) as db:
        doc = Document(
            actor_id=db.scalar(select(User.id)),
            project_id=db.scalar(select(Project.id)),
            filename="demo-long.pdf",
            version=1,
            embedding_model="",
            content=bytes(pdf.output()),
            checksum=uuid4().hex,
        )
        key = queue(db, doc)["id"]
    with start_worker(
        app,
        perform_ping_check=False,
        pool="solo",
        queues=["estatepilot.documents"],
        shutdown_timeout=20,
    ):
        index_next.apply_async(queue="estatepilot.documents")
        for _ in range(150):
            with Session(engine()) as db:
                state = db.get(Document, key).status
            if state in {"ready", "failed"}:
                break
            time.sleep(0.2)
        assert state == "ready"
        with Session(engine()) as db:
            assert (
                db.scalar(select(func.count()).select_from(Chunk).where(Chunk.document_id == key))
                == 15
            )


@isolated
@pytest.mark.skipif(os.getenv("SUSTAINED_BEAT") != "1", reason="optional wall clock test")
def test_live_beat(monkeypatch, tmp_path):
    from threading import Thread

    from celery.beat import Service
    from celery.contrib.testing.worker import start_worker
    from celery.signals import task_postrun
    from estatepilot.worker import app

    monkeypatch.setenv("AUTOMATION_ENABLED", "true")
    monkeypatch.setenv("OPENING_HOUR", "0")
    monkeypatch.setenv("CLOSING_HOUR", "24")
    monkeypatch.setenv("WORKING_DAYS", "[0,1,2,3,4,5,6]")
    key = setup_tasks(2, due=datetime.now(UTC) - timedelta(seconds=1))
    observed = []
    done = Event()

    def collect(sender, **kwargs):
        if sender.name == "estatepilot.dispatch":
            observed.append(kwargs["retval"])
            if len(observed) >= 2:
                done.set()

    task_postrun.connect(collect, weak=False)
    service = Service(app=app, max_interval=1, schedule_filename=str(tmp_path / "beat"))
    thread = Thread(target=service.start, daemon=True)
    try:
        with start_worker(
            app,
            perform_ping_check=False,
            pool="solo",
            queues=["estatepilot"],
            loglevel="INFO",
            shutdown_timeout=15,
        ):
            thread.start()
            try:
                assert done.wait(85), (observed, states(key))
                assert observed[:2] == [1, 1]
                assert states(key) == [("simulated", 1), ("simulated", 1)]
            finally:
                service.stop(wait=False)
                thread.join(5)
    finally:
        task_postrun.disconnect(collect)
