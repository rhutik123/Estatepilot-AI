"""Bounded, permission-scoped lists and daily sales activities."""

from datetime import UTC, datetime
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Query
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field
from sqlalchemy import String, cast, func, literal, or_, select, union_all

from estatepilot.auth import DB, Actor
from estatepilot.automation import eligible
from estatepilot.crm import CallOutcome, LeadView, find, next_due, scope
from estatepilot.inventory import ProjectView, UnitView
from estatepilot.models import (
    Activity,
    AgentRun,
    Assignment,
    Interaction,
    Lead,
    Message,
    Project,
    Review,
    Task,
    Unit,
    User,
)

router = APIRouter(prefix="/api/v1/work")


class Filters(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    q: str = Field("", max_length=100)
    offset: int = Field(0, ge=0)
    limit: int = Field(10, ge=1, le=100)
    project: UUID | None = None
    owner: UUID | None = None
    priority: Literal["high", "normal", "medium"] | None = None
    state: str = Field("", max_length=40)
    sort: str = Field("", max_length=40)


def search(query, text, fields):
    if text:
        query = query.where(
            or_(*(cast(field, String).icontains(text, autoescape=True) for field in fields))
        )
    return query


def page(db, query, filters, order):
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    result = db.execute(query.order_by(*order).offset(filters.offset).limit(filters.limit))
    return total, result


def lead_filters(query, filters):
    if filters.owner:
        query = query.where(Lead.owner_id == filters.owner)
    if filters.priority:
        query = query.where(Lead.priority == filters.priority)
    return query


@router.post("/browse/{kind}")
def browse(kind: Literal["leads", "projects", "units"], data: Filters, db: DB, actor: Actor):
    if kind == "leads":
        model, view = Lead, LeadView
        earliest = next_due(Lead.id).scalar_subquery()
        query = (
            lead_filters(scope(actor), data)
            .outerjoin(Project)
            .add_columns(earliest.label("next_due"))
        )
        fields = {
            "name": Lead.name,
            "stage": Lead.stage,
            "project": Project.name,
            "budget": Lead.budget_inr,
            "next_followup": earliest,
        }
        more = [
            Lead.email,
            Lead.phone,
            Lead.source,
            Lead.preferred_location,
            Lead.configuration,
            Lead.requirements,
        ]
    elif kind == "units":
        model, view = Unit, UnitView
        query = select(Unit).join(Project)
        fields = {
            "unit": Unit.building + "-" + Unit.number,
            "project": Project.name,
            "configuration": Unit.configuration,
            "area": Unit.area_sqft,
            "price": Unit.price_inr,
            "status": Unit.status,
        }
        more = [Unit.kind, Unit.floor, Unit.facing, Unit.features]
    else:
        model, view = Project, ProjectView
        query = select(Project)
        fields = {
            "name": Project.name,
            "location": Project.location,
            "amenities": Project.amenities,
            "description": Project.description,
        }
        more = []
    if data.project:
        query = query.where(Project.id == data.project)
    if data.state and kind != "projects":
        query = query.where((Lead.stage if kind == "leads" else Unit.status) == data.state)
    query = search(query, data.q, [v for k, v in fields.items() if k != "next_followup"] + more)
    order = [model.created_at.desc()] if kind == "leads" else [next(iter(fields.values()))]
    if data.sort:
        col = fields.get(data.sort.removeprefix("-"))
        if col is None:
            raise HTTPException(422, "Unknown sort")
        order = [(col.desc() if data.sort.startswith("-") else col.asc()).nulls_last()]
    total, result = page(db, query, data, [*order, model.id])
    items = []
    for row in result:
        item = view.model_validate(row[0], from_attributes=True).model_dump()
        if kind == "leads":
            item["next_due"] = row.next_due
            item["version"] = row[0].updated_at
        items.append(item)
    return {"total": total, "items": items}


@router.get("/projects")
def choices(db: DB, actor: Actor):
    return db.execute(select(Project.id, Project.name).order_by(Project.name)).mappings().all()


class WorkFilters(Filters):
    start: AwareDatetime
    end: AwareDatetime
    period: Literal["open", "today", "overdue", "upcoming", "history"] = "open"
    channel: Literal["", "call", "visit", "reminder", "whatsapp"] = ""
    lead: UUID | None = None


@router.post("/tasks")
def tasks(data: WorkFilters, db: DB, actor: Actor):
    if not 0 < (data.end - data.start).total_seconds() <= 26 * 3600:
        raise HTTPException(422, "Invalid day")
    project = func.coalesce(Task.visit_project_id, Lead.project_id)
    query = (
        lead_filters(scope(actor), data)
        .join(Task)
        .outerjoin(Project, Project.id == project)
        .join(User, User.id == Lead.owner_id)
        .with_only_columns(
            Task.id,
            Task.lead_id,
            Task.due,
            Task.body,
            Task.status,
            Task.channel,
            Task.resolution,
            Task.sequence_id,
            Lead.name,
            Project.name.label("project"),
            User.username,
        )
    )
    if data.lead:
        query = query.where(Lead.id == data.lead)
    if data.project:
        query = query.where(project == data.project)
    if data.channel:
        query = query.where(Task.channel == data.channel)
    query = search(query, data.q, [Lead.name, Task.body, Project.name, User.username])
    active = Task.status.in_(["pending", "due"])
    history = data.period == "history"
    query = query.where(~active if history else active & Lead.stage.not_in(["won", "lost"]))
    now = datetime.now(UTC)
    if data.period == "today":
        query = query.where(Task.due >= data.start, Task.due < data.end)
    elif data.period == "overdue":
        query = query.where(Task.due < now)
    elif data.period == "upcoming":
        query = query.where(Task.due >= now)
    total, result = page(
        db, query, data, [Task.updated_at.desc() if history else Task.due, Task.id]
    )
    return {"total": total, "items": result.mappings().all()}


class Schedule(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    channel: Literal["call", "visit"]
    due: AwareDatetime
    project_id: UUID | None = None
    body: str = Field(min_length=1, max_length=500)


def future(due):
    if due is None or due <= datetime.now(UTC):
        raise HTTPException(422, "Choose a future time")


@router.post("/{lead_id}/schedule", status_code=201)
def schedule(lead_id: UUID, data: Schedule, db: DB, actor: Actor):
    lead = find(db, actor, lead_id)
    if not eligible(lead):
        raise HTTPException(409, "Follow-ups are stopped for this lead")
    future(data.due)
    if data.channel == "visit" and (not data.project_id or not db.get(Project, data.project_id)):
        raise HTTPException(422, "Choose a project for the visit")
    if data.channel == "call" and data.project_id:
        raise HTTPException(422, "A call uses the lead project")
    if db.scalar(
        select(Task.id).where(
            Task.lead_id == lead_id,
            Task.due == data.due,
            Task.channel == data.channel,
            Task.status.in_(["pending", "due"]),
        )
    ):
        raise HTTPException(409, "Already scheduled for that time")
    task = Task(
        lead_id=lead_id,
        body=data.body,
        channel=data.channel,
        due=data.due,
        visit_project_id=data.project_id,
        dedupe=str(uuid4()),
    )
    db.add(task)
    db.commit()
    return {"id": task.id}


class Decision(BaseModel):
    action: Literal["complete", "cancel", "reschedule", "no_show"]
    due: AwareDatetime | None = None
    expected: AwareDatetime
    outcome: CallOutcome | None = None
    notes: str = Field("", max_length=500)


@router.post("/{lead_id}/tasks/{key}")
def decide(lead_id: UUID, key: UUID, data: Decision, db: DB, actor: Actor):
    lead = find(db, actor, lead_id)
    task = db.scalar(select(Task).where(Task.id == key, Task.lead_id == lead_id).with_for_update())
    if not task:
        raise HTTPException(404)
    if task.status not in ("pending", "due") or task.due != data.expected:
        raise HTTPException(409, "Task changed. Refresh and try again.")
    if task.channel == "whatsapp" or (task.sequence_id and data.action != "complete"):
        raise HTTPException(409, "Manage this sequence from Follow-ups")
    if data.action == "no_show" and task.channel != "visit":
        raise HTTPException(422, "Only visits can be marked missed")
    if data.action == "reschedule":
        future(data.due)
        if not eligible(lead):
            raise HTTPException(409, "Follow-ups are stopped for this lead")
        if db.scalar(
            select(Task.id).where(
                Task.lead_id == lead_id,
                Task.id != key,
                Task.channel == task.channel,
                Task.due == data.due,
                Task.status.in_(["pending", "due"]),
            )
        ):
            raise HTTPException(409, "Already scheduled for that time")
        task.due = data.due
        task.status = "pending"
    else:
        task.status = {"complete": "done", "cancel": "cancelled", "no_show": "no_show"}[data.action]
    if data.outcome:
        if data.action != "complete" or task.channel != "call":
            raise HTTPException(422, "Only completed calls have call outcomes")
        db.add(
            Interaction(
                lead_id=lead_id, actor_id=actor.id, outcome=data.outcome, notes=data.notes.strip()
            )
        )
    task.resolution = data.notes.strip()
    if task.channel == "reminder":
        db.flush()
        lead.next_followup = task.due if data.action == "reschedule" else None
    db.commit()
    return {"status": task.status}


@router.get("/{lead_id}/timeline")
def timeline(lead_id: UUID, db: DB, actor: Actor, offset: int = Query(0, ge=0)):
    find(db, actor, lead_id)

    def events(model, title, detail, due=None):
        return select(
            model.id,
            model.created_at.label("at"),
            title.label("title"),
            detail.label("detail"),
            (due if due is not None else literal(None)).label("due"),
        ).where(model.lead_id == lead_id)

    log = union_all(
        events(Activity, Activity.title, Activity.detail, Activity.due),
        select(Lead.id, Lead.created_at, literal("Lead created"), Lead.source, literal(None)).where(
            Lead.id == lead_id
        ),
        events(
            Interaction,
            "Call · " + Interaction.outcome,
            Interaction.notes,
            Interaction.next_followup,
        ),
        events(Assignment, literal("Assigned to"), User.username).join(
            User, User.id == Assignment.owner_id
        ),
        events(Message, Message.direction + " · " + Message.status, Message.body),
        events(Review, literal("Inquiry review"), Review.decision),
        events(AgentRun, literal("Sales assistant"), AgentRun.tool + " · " + AgentRun.status),
    ).subquery()
    return (
        db.execute(select(log).order_by(log.c.at.desc(), log.c.id).offset(offset).limit(25))
        .mappings()
        .all()
    )
