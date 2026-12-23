from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from estatepilot.auth import DB, Actor, Admin
from estatepilot.models import Project, Unit

router = APIRouter(prefix="/api/v1")


class ProjectForm(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=120)
    location: str = Field(min_length=1, max_length=120)
    amenities: str = Field(max_length=1000)
    description: str = Field(max_length=3000)


class ProjectView(ProjectForm):
    id: UUID
    is_demo: bool


class UnitForm(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    project_id: UUID
    floor: str = Field(default="", max_length=30)
    facing: str = Field(default="", max_length=60)
    features: str = Field(default="", max_length=500)
    building: str = Field(min_length=1, max_length=60)
    number: str = Field(min_length=1, max_length=60)
    configuration: str = Field(min_length=1, max_length=100)
    kind: Literal["residential", "commercial"]
    price_inr: int = Field(gt=0, le=2147483647)
    area_sqft: int = Field(gt=0, le=10000000)
    status: Literal[
        "available",
        "on_hold",
        "booking_pending_approval",
        "booked",
        "sold",
        "blocked",
        "unlisted",
    ]


class UnitView(UnitForm):
    id: UUID
    is_demo: bool


def persist(db, row, data):
    if not row:
        raise HTTPException(404, "Record unavailable")
    if isinstance(data, UnitForm) and not db.get(Project, data.project_id):
        raise HTTPException(422, "Unknown project")
    for key, value in data.model_dump().items():
        setattr(row, key, value)
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Duplicate project or unit") from None
    return row


@router.get("/projects", response_model=list[ProjectView])
def projects(db: DB, actor: Actor):
    return db.scalars(select(Project).order_by(Project.name)).all()


@router.post("/projects", response_model=ProjectView, status_code=201)
def add_project(db: DB, actor: Admin, data: ProjectForm):
    return persist(db, Project(), data)


@router.put("/projects/{key}", response_model=ProjectView)
def edit_project(key: UUID, db: DB, actor: Admin, data: ProjectForm):
    return persist(db, db.get(Project, key), data)


@router.get("/units", response_model=list[UnitView])
def units(
    db: DB,
    actor: Actor,
    project_id: UUID | None = None,
    status: str | None = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
):
    query = select(Unit)
    if project_id:
        query = query.where(Unit.project_id == project_id)
    if status:
        query = query.where(Unit.status == status)
    return db.scalars(
        query.order_by(Unit.project_id, Unit.building, Unit.number).offset(offset).limit(limit)
    ).all()


@router.post("/units", response_model=UnitView, status_code=201)
def add_unit(db: DB, actor: Admin, data: UnitForm):
    return persist(db, Unit(), data)


@router.put("/units/{key}", response_model=UnitView)
def edit_unit(key: UUID, db: DB, actor: Admin, data: UnitForm):
    return persist(db, db.get(Unit, key), data)
