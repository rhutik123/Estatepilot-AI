from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy import update as sql_update

from estatepilot.auth import DB, Actor, Admin
from estatepilot.models import Assignment, Interaction, Lead, Project, Task, User

router = APIRouter(prefix="/api/v1/leads")


class LeadInput(BaseModel):
    @model_validator(mode="after")
    def range_check(self):
        if (
            self.min_budget_inr is not None
            and self.budget_inr is not None
            and self.min_budget_inr > self.budget_inr
        ):
            raise ValueError("Minimum budget exceeds maximum")
        return self

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=100)
    phone: str = Field(default="", pattern=r"^(?:\+?[0-9]{7,15})?$")
    email: str = Field(default="", max_length=254, pattern=r"^(?:[^\s@]+@[^\s@]+\.[^\s@]+)?$")
    preferred_channel: Literal["call", "whatsapp", "email"] = "call"
    preferred_location: str = Field(default="", max_length=120)
    property_type: Literal["", "residential", "commercial"] = ""
    configuration: str = Field(default="", max_length=100)
    purpose: str = Field(default="", max_length=120)
    timeline: str = Field(default="", max_length=120)
    priority: Literal["normal", "medium", "high"] = "normal"
    notes: str = Field(default="", max_length=2000)
    min_budget_inr: int | None = Field(default=None, ge=0, le=2147483647)
    source: str = Field(min_length=1, max_length=60)
    budget_inr: int | None = Field(default=None, ge=0, le=2147483647)
    requirements: str = Field(default="", max_length=1000)
    stage: Literal[
        "new",
        "contacted",
        "qualified",
        "site_visit_scheduled",
        "negotiation",
        "won",
        "lost",
        "nurture",
    ] = "new"
    owner_id: UUID | None = None
    project_id: UUID | None = None
    next_followup: AwareDatetime | None = None


class LeadEdit(LeadInput):
    version: AwareDatetime | None = None


class LeadView(LeadInput):
    id: UUID
    is_demo: bool
    created_at: AwareDatetime


CallOutcome = Literal[
    "connected",
    "no_answer",
    "call_back_requested",
    "interested",
    "not_interested",
    "wrong_number",
    "site_visit_requested",
    "other",
]


class Call(BaseModel):
    outcome: CallOutcome
    notes: str = Field(max_length=2000)
    next_followup: AwareDatetime | None = None


class History(Call):
    id: UUID
    actor_id: UUID
    created_at: AwareDatetime


def next_due(lead_id):
    return select(func.min(Task.due)).where(
        Task.lead_id == lead_id, Task.status.in_(["pending", "due"])
    )


def scope(actor):
    query = select(Lead).where(~Lead.archived)
    return query if actor.role == "admin" else query.where(Lead.owner_id == actor.id)


def find(db, actor, key):
    row = db.scalar(scope(actor).where(Lead.id == key).with_for_update())
    if not row:
        raise HTTPException(404, "Lead unavailable")
    return row


@router.get("", response_model=list[LeadView])
def leads(
    db: DB,
    actor: Actor,
    q: str = Query("", max_length=100),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
):
    return db.scalars(
        scope(actor)
        .where(Lead.name.icontains(q, autoescape=True))
        .order_by(Lead.created_at.desc(), Lead.name, Lead.id)
        .limit(limit)
        .offset(offset)
    ).all()


def save(db, actor, row, data):
    owner = data.owner_id or row.owner_id or actor.id
    if actor.role != "admin" and owner != actor.id:
        raise HTTPException(403, "Cannot reassign this lead")
    target = db.get(User, owner, with_for_update=True)
    if not target or not target.active or target.role != "salesperson":
        raise HTTPException(422, "Choose a salesperson")
    if data.project_id and not db.get(Project, data.project_id):
        raise HTTPException(422, "Unknown project")
    for key, value in data.model_dump(exclude={"owner_id", "version"}).items():
        setattr(row, key, value)
    if row.stage in {"won", "lost"} or row.paused or row.opted_out:
        db.execute(
            sql_update(Task)
            .where(Task.lead_id == row.id, Task.status.in_(["pending", "due"]))
            .values(status="cancelled")
        )
        row.next_followup = None
    row.owner_id = owner
    db.add(row)
    db.commit()
    return row


@router.post("", response_model=LeadView, status_code=201)
def create(data: LeadInput, db: DB, actor: Actor):
    return save(db, actor, Lead(), data)


@router.put("/{key}", response_model=LeadView)
def update(key: UUID, data: LeadEdit, db: DB, actor: Actor):
    lead = find(db, actor, key)
    if data.version and lead.updated_at != data.version:
        raise HTTPException(409, "This lead changed. Close and reopen before saving.")
    return save(db, actor, lead, data)


@router.post("/{key}/calls", response_model=History, status_code=201)
def log(key: UUID, data: Call, db: DB, actor: Actor):
    row = find(db, actor, key)
    if data.next_followup and (row.paused or row.opted_out or row.stage in {"won", "lost"}):
        raise HTTPException(409, "Follow-ups are stopped for this lead")
    row.next_followup = data.next_followup
    call = Interaction(lead_id=key, actor_id=actor.id, **data.model_dump())
    db.add(call)
    db.commit()
    return call


@router.get("/{key}/calls", response_model=list[History])
def history(key: UUID, db: DB, actor: Actor):
    find(db, actor, key)
    return db.scalars(
        select(Interaction)
        .where(Interaction.lead_id == key)
        .order_by(Interaction.created_at.desc())
    ).all()


@router.get("/archived")
def archived(db: DB, actor: Admin):
    return (
        db.execute(select(Lead.id, Lead.name).where(Lead.archived).order_by(Lead.name))
        .mappings()
        .all()
    )


@router.post("/{key}/archive/{action}")
def archive(key: UUID, action: Literal["archive", "restore"], db: DB, actor: Admin):
    lead = db.get(Lead, key, with_for_update=True)
    if not lead:
        raise HTTPException(404)
    if action == "archive":
        lead.paused = True
        lead.next_followup = None
        db.execute(
            sql_update(Task)
            .where(Task.lead_id == key, Task.status.in_(["pending", "due"]))
            .values(status="cancelled")
        )
    elif not db.get(User, lead.owner_id, with_for_update=True).active:
        raise HTTPException(409, "Enable previous owner first")
    lead.archived = action == "archive"
    db.commit()
    return {"archived": lead.archived}


@router.get("/{key}/assignments")
def assignments(key: UUID, db: DB, actor: Actor):
    find(db, actor, key)
    return (
        db.execute(
            select(Assignment.created_at, User.username, Assignment.actor_id)
            .join(User, User.id == Assignment.owner_id)
            .where(Assignment.lead_id == key)
            .order_by(Assignment.created_at.desc())
        )
        .mappings()
        .all()
    )
