"""Structured project hierarchy (Project -> Site -> Building -> Floor -> Unit)."""

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from estatepilot.auth import DB, Actor, Admin
from estatepilot.models import Audit, Building, Floor, Project, Site, Unit
from estatepilot.rbac import require_project_access

router = APIRouter(prefix="/api/v1/hierarchy")

UnitStatus = Literal[
    "available",
    "on_hold",
    "booking_pending_approval",
    "booked",
    "sold",
    "blocked",
    "unlisted",
]


@router.get("/projects/{project_id}")
def get_tree(project_id: UUID, db: DB, actor: Actor):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    require_project_access(db, actor, project_id)

    sites = db.scalars(
        select(Site).where(Site.project_id == project_id).order_by(Site.name)
    ).all()
    buildings = db.scalars(
        select(Building).where(Building.project_id == project_id).order_by(Building.name)
    ).all()
    b_ids = [b.id for b in buildings]
    floors = (
        db.scalars(
            select(Floor).where(Floor.building_id.in_(b_ids)).order_by(Floor.number)
        ).all()
        if b_ids
        else []
    )
    return {
        "project_id": project.id,
        "status": project.status,
        "sites": [
            {
                "id": s.id,
                "name": s.name,
                "address": s.address,
                "status": s.status,
                "buildings": [
                    {
                        "id": b.id,
                        "name": b.name,
                        "status": b.status,
                        "floors": [
                            {"id": f.id, "number": f.number, "label": f.label}
                            for f in floors
                            if f.building_id == b.id
                        ],
                    }
                    for b in buildings
                    if b.site_id == s.id
                ],
            }
            for s in sites
        ],
    }


class SiteInput(BaseModel):
    project_id: UUID
    name: str = Field(min_length=1, max_length=120)
    address: str = Field(default="", max_length=300)


@router.post("/sites", status_code=201)
def create_site(data: SiteInput, db: DB, actor: Admin):
    if not db.get(Project, data.project_id):
        raise HTTPException(404, "Project not found")
    site = Site(project_id=data.project_id, name=data.name.strip(), address=data.address.strip())
    db.add(site)
    try:
        db.flush()
        db.add(
            Audit(
                actor_id=actor.id,
                entity="sites",
                action="insert",
                record_id=site.id,
                after_data={"project_id": str(site.project_id), "name": site.name},
            )
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Site name already exists in this project") from None
    return {"id": site.id, "name": site.name}


class BuildingInput(BaseModel):
    site_id: UUID
    name: str = Field(min_length=1, max_length=120)


@router.post("/buildings", status_code=201)
def create_building(data: BuildingInput, db: DB, actor: Admin):
    site = db.get(Site, data.site_id)
    if not site:
        raise HTTPException(404, "Site not found")
    bld = Building(project_id=site.project_id, site_id=site.id, name=data.name.strip())
    db.add(bld)
    try:
        db.flush()
        db.add(
            Audit(
                actor_id=actor.id,
                entity="buildings",
                action="insert",
                record_id=bld.id,
                after_data={"site_id": str(bld.site_id), "name": bld.name},
            )
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Building name already exists in this site") from None
    return {"id": bld.id, "name": bld.name}


class FloorInput(BaseModel):
    building_id: UUID
    number: int = Field(ge=-5, le=200)
    label: str = Field(default="", max_length=60)


@router.post("/floors", status_code=201)
def create_floor(data: FloorInput, db: DB, actor: Admin):
    if not db.get(Building, data.building_id):
        raise HTTPException(404, "Building not found")
    floor = Floor(
        building_id=data.building_id,
        number=data.number,
        label=data.label.strip() or f"Floor {data.number}",
    )
    db.add(floor)
    try:
        db.flush()
        db.add(
            Audit(
                actor_id=actor.id,
                entity="floors",
                action="insert",
                record_id=floor.id,
                after_data={"building_id": str(floor.building_id), "number": floor.number},
            )
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Floor number already exists in this building") from None
    return {"id": floor.id, "number": floor.number, "label": floor.label}


class ProjectStatusUpdate(BaseModel):
    status: Literal["active", "inactive", "completed", "archived"]
    reason: str = Field(default="", max_length=300)


@router.patch("/projects/{project_id}/status")
def update_project_status(project_id: UUID, data: ProjectStatusUpdate, db: DB, actor: Admin):
    project = db.get(Project, project_id, with_for_update=True)
    if not project:
        raise HTTPException(404, "Project not found")
    before = {"status": project.status}
    project.status = data.status
    db.add(
        Audit(
            actor_id=actor.id,
            entity="projects",
            action="status_override",
            record_id=project.id,
            before_data=before,
            after_data={"status": data.status},
            reason=data.reason.strip(),
        )
    )
    db.commit()
    return {"id": project.id, "status": project.status}


class UnitStatusOverride(BaseModel):
    status: UnitStatus
    reason: str = Field(min_length=3, max_length=300)


@router.post("/units/{unit_id}/override-status")
def override_unit_status(unit_id: UUID, data: UnitStatusOverride, db: DB, actor: Admin):
    unit = db.get(Unit, unit_id, with_for_update=True)
    if not unit:
        raise HTTPException(404, "Unit not found")
    before = {"status": unit.status, "status_reason": unit.status_reason}
    unit.status = data.status
    unit.status_reason = data.reason.strip()
    db.add(
        Audit(
            actor_id=actor.id,
            entity="units",
            action="status_override",
            record_id=unit.id,
            before_data=before,
            after_data={"status": unit.status, "status_reason": unit.status_reason},
            reason=unit.status_reason,
        )
    )
    db.commit()
    return {"id": unit.id, "status": unit.status, "status_reason": unit.status_reason}
