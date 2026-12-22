from estatepilot.delivery import Delivery, Provider

"""Demo-only sequence execution. Lock lead first for all state changes."""

from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import exists, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import aliased

from estatepilot.auth import DB, Actor, Admin
from estatepilot.crm import scope
from estatepilot.db import Settings
from estatepilot.models import Lead, Message, Sequence, Task

router = APIRouter(prefix="/api/v1/automation")


class Schedule(Settings):
    whatsapp_mode: str = "simulator"
    automation_enabled: bool = False
    working_days: set[int] = Field(default_factory=lambda: set(range(7)))
    opening_hour: int = Field(default=9, ge=0, le=23)
    closing_hour: int = Field(default=19, ge=1, le=24)
    working_timezone: str = "Asia/Kolkata"
    redis_url: str = "redis://127.0.0.1:6379/0"


class Step(BaseModel):
    delay_minutes: int = Field(ge=0, le=43200)
    channel: Literal["call", "whatsapp"]
    body: str = Field(min_length=1, max_length=500)


class Plan(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    enabled: bool
    steps: list[Step] = Field(min_length=1, max_length=12)


class SimulatorWhatsAppProvider:
    def send(self, db, request: Delivery):
        request.validate()
        task = request.task
        ref = "sim-" + task.dedupe
        db.add(
            Message(
                lead_id=task.lead_id,
                provider_id=ref,
                direction="outbound",
                body=task.body,
                status="simulated_delivered",
            )
        )
        return ref


def cancel(db, key):
    db.get(Lead, key).next_followup = None
    db.execute(
        update(Task)
        .where(Task.lead_id == key, Task.status.in_(["pending", "due"]))
        .values(status="cancelled")
    )


def locked(db, actor, key):
    lead = db.scalar(scope(actor).where(Lead.id == key).with_for_update())
    if not lead:
        raise HTTPException(404, "Lead unavailable")
    return lead


def eligible(lead):
    return (
        lead.is_demo
        and not lead.archived
        and not lead.paused
        and not lead.opted_out
        and lead.stage not in {"lost", "won"}
    )


@router.get("/plans")
def plans(db: DB, actor: Actor):
    return db.scalars(select(Sequence).order_by(Sequence.name)).all()


@router.post("/plans")
def save_plan(data: Plan, db: DB, actor: Admin, key: UUID | None = None):
    plan = db.get(Sequence, key, with_for_update=True) if key else Sequence()
    if not plan:
        raise HTTPException(404)
    if key:
        db.execute(
            update(Task)
            .where(Task.sequence_id == key, Task.status.in_(["pending", "due"]))
            .values(status="cancelled")
        )
    plan.name = data.name
    plan.enabled = data.enabled
    plan.steps = data.model_dump()["steps"]
    db.add(plan)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Sequence name taken") from None
    return {"id": plan.id}


@router.get("/{key}/state")
def state(key: UUID, db: DB, actor: Actor):
    lead = locked(db, actor, key)
    return {
        "consent": bool(lead.consent_at),
        "paused": lead.paused,
        "opted_out": lead.opted_out,
        "tasks": db.scalars(
            select(Task)
            .where(Task.lead_id == key, Task.channel.in_(["call", "whatsapp"]))
            .order_by(Task.due.desc())
            .limit(50)
        ).all(),
        "messages": db.scalars(
            select(Message)
            .where(Message.lead_id == key)
            .order_by(Message.created_at.desc())
            .limit(50)
        ).all(),
    }


class Action(BaseModel):
    action: Literal["consent", "pause", "resume", "opt_out", "reply", "approve", "complete"]
    reference: UUID | None = None
    text: str = Field(default="", max_length=500)


@router.post("/{key}/action")
def change(key: UUID, data: Action, db: DB, actor: Actor):
    lead = locked(db, actor, key)
    now = datetime.now(UTC)
    if not lead.is_demo:
        raise HTTPException(403)
    match data.action:
        case "consent" | "resume":
            if lead.opted_out:
                raise HTTPException(409, "Opted out")
            if data.action == "consent":
                lead.consent_at = now
            else:
                lead.paused = False
        case "pause" | "reply" | "opt_out":
            lead.paused = True
            if data.action == "reply":
                if not data.text.strip():
                    raise HTTPException(422, "Enter reply")
                db.add(
                    Message(
                        lead_id=key,
                        body=data.text,
                        provider_id="sim-" + uuid4().hex,
                        direction="inbound",
                        status="simulated_received",
                    )
                )
            if data.action == "opt_out" or (
                data.action == "reply" and data.text.strip().lower() in {"stop", "unsubscribe"}
            ):
                lead.opted_out = True
                lead.consent_at = None
            cancel(db, key)
        case "complete":
            task = db.get(Task, data.reference) if data.reference else None
            if (
                not task
                or task.lead_id != key
                or task.channel != "call"
                or task.status not in {"pending", "due"}
            ):
                raise HTTPException(409, "Call unavailable")
            task.status = "done"
        case "approve":
            plan = (
                db.get(Sequence, data.reference, with_for_update=True) if data.reference else None
            )
            if not plan or not plan.enabled or not eligible(lead) or not lead.consent_at:
                raise HTTPException(409, "Check sequence, lead status, consent and pause")
            due = now
            for i, step in enumerate(plan.steps):
                due += timedelta(minutes=step["delay_minutes"])
                token = f"{key}-{plan.id}-{plan.updated_at.isoformat()}-{i}"
                db.add(
                    Task(
                        lead_id=key,
                        sequence_id=plan.id,
                        step_index=i,
                        due=due,
                        channel=step["channel"],
                        body=step["body"].replace("{name}", lead.name),
                        dedupe=token,
                    )
                )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Sequence version already assigned") from None
    return {"ok": True}


def open_now(config: Schedule, now: datetime):
    local = now.astimezone(ZoneInfo(config.working_timezone))
    return (
        local.weekday() in config.working_days
        and config.opening_hour <= local.hour < config.closing_hour
    )


def dispatch(db, config: Schedule, now: datetime | None, sender: Provider):
    if not config.automation_enabled or config.whatsapp_mode != "simulator":
        return 0
    started = now or datetime.now(UTC)
    earlier = aliased(Task)
    blocked = exists().where(
        earlier.lead_id == Task.lead_id,
        earlier.sequence_id == Task.sequence_id,
        earlier.step_index < Task.step_index,
        earlier.status == "pending",
    )
    query = select(Task.id, Task.lead_id).where(
        Task.channel.in_(["call", "whatsapp"]),
        Task.status == "pending",
        Task.due <= started,
        ~blocked,
    )
    if not open_now(config, started):
        query = query.where(Task.channel == "call")
    batch = db.execute(query.order_by(Task.due, Task.id).limit(50)).all()
    count = 0
    for key, lead_id in batch:
        # Never hold another lead lock while waiting for an opt-out or plan edit.
        lead = db.scalar(
            select(Lead)
            .where(Lead.id == lead_id)
            .with_for_update(skip_locked=True)
            .execution_options(populate_existing=True)
        )
        if not lead:
            db.commit()
            continue
        task = db.get(Task, key, with_for_update=True, populate_existing=True)
        instant = now or datetime.now(UTC)
        if task.status != "pending" or task.due > instant:
            db.commit()
            continue
        if not eligible(lead) or (
            task.sequence_id
            and (
                not lead.consent_at
                or not db.get(Sequence, task.sequence_id, populate_existing=True).enabled
            )
        ):
            task.status = "cancelled"
        elif task.channel == "call":
            task.status = "due"
        elif not lead.consent_at or not task.sequence_id:
            task.status = "cancelled"
        elif open_now(config, instant):
            task.attempts += 1
            try:
                with db.begin_nested():
                    sender.send(
                        db,
                        Delivery(
                            task,
                            approved=task.sequence_id is not None,
                            consent=bool(lead.consent_at),
                        ),
                    )
                task.status = "simulated"
                count += 1
            except (TimeoutError, ConnectionError):
                if task.attempts >= 3:
                    task.status = "failed"
                    if task.sequence_id:
                        db.execute(
                            update(Task)
                            .where(
                                Task.lead_id == lead_id,
                                Task.sequence_id == task.sequence_id,
                                Task.step_index > task.step_index,
                                Task.status == "pending",
                            )
                            .values(status="cancelled")
                        )
                else:
                    task.due = instant + timedelta(minutes=2**task.attempts)
        db.commit()
    return count
