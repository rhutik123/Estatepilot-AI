"""Aggregate authorized, non-archived leads without transferring contact rows."""

from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import AwareDatetime
from sqlalchemy import func, select

from estatepilot.auth import DB, Actor
from estatepilot.crm import scope
from estatepilot.models import Interaction, Lead, Task, Unit

router = APIRouter(prefix="/api/v1")


def conversion(total, won):
    return f"{100 * won / total:.1f}%" if total else "—"


@router.get("/overview")
def overview(
    db: DB,
    actor: Actor,
    start: AwareDatetime,
    end: AwareDatetime,
    owner: UUID | None = None,
    project: UUID | None = None,
    stage: str | None = None,
    since: AwareDatetime | None = None,
):
    if end <= start or (end - start).total_seconds() > 26 * 3600:
        raise HTTPException(422, "Invalid day range")
    if actor.role != "admin" and owner and owner != actor.id:
        raise HTTPException(403, "Only your assigned leads are available")
    query = scope(actor).with_only_columns(Lead.id, Lead.stage, Lead.owner_id, Lead.project_id)
    for column, value in [(Lead.owner_id, owner), (Lead.stage, stage)]:
        if value is not None:
            query = query.where(column == value)
    if since:
        query = query.where(Lead.created_at >= since)
    task_leads = query.subquery()
    if project is not None:
        query = query.where(Lead.project_id == project)
    filtered = query.subquery()
    rows = filtered.c
    active = rows.stage.not_in(["won", "lost"])
    won = func.count().filter(rows.stage == "won")
    total, opened, closed = db.execute(
        select(
            func.count(),
            func.count().filter(active),
            won,
        )
    ).one()
    task_counts = (
        select(
            func.count().filter(Task.due >= start, Task.due < end),
            func.count().filter(Task.due < datetime.now(UTC)),
        )
        .select_from(Task)
        .join(task_leads, Task.lead_id == task_leads.c.id)
        .where(task_leads.c.stage.not_in(["won", "lost"]), Task.status.in_(["pending", "due"]))
    )
    if project is not None:
        task_counts = task_counts.where(
            func.coalesce(Task.visit_project_id, task_leads.c.project_id) == project
        )
    due, overdue = db.execute(task_counts).one()
    calls = db.scalar(
        select(func.count())
        .select_from(Interaction)
        .join(filtered, Interaction.lead_id == rows.id)
        .where(Interaction.created_at >= start, Interaction.created_at < end)
    )
    visits = (
        select(func.count())
        .select_from(Task)
        .join(task_leads, Task.lead_id == task_leads.c.id)
        .where(
            Task.channel == "visit", Task.due >= start, Task.due < end, Task.status != "cancelled"
        )
    )
    available = select(func.count()).select_from(Unit).where(Unit.status == "available")
    if project:
        visits = visits.where(
            func.coalesce(Task.visit_project_id, task_leads.c.project_id) == project
        )
        available = available.where(Unit.project_id == project)
    created = db.scalar(
        select(func.count())
        .select_from(Lead)
        .join(filtered, Lead.id == rows.id)
        .where(Lead.created_at >= start, Lead.created_at < end)
    )
    stages = dict(db.execute(select(rows.stage, func.count()).group_by(rows.stage)).all())
    projects = {
        str(key or ""): n
        for key, n in db.execute(select(rows.project_id, func.count()).group_by(rows.project_id))
    }
    owners = {
        str(key): {"Total leads": n, "Won": w, "Conversion": conversion(n, w)}
        for key, n, w in db.execute(
            select(rows.owner_id, func.count(), won).group_by(rows.owner_id)
        )
    }
    return {
        "totals": {
            "Total leads": total,
            "New": stages.get("new", 0),
            "Qualified": stages.get("qualified", 0),
            "Active": opened,
            "Due today": due,
            "Overdue": overdue,
            "Won": closed,
            "Conversion": conversion(total, closed),
        },
        "today": {
            "Leads added": created,
            "Calls logged": calls,
            "Site visits": db.scalar(visits),
            "Available units": db.scalar(available),
        },
        "stages": stages,
        "projects": projects,
        "owners": owners,
    }
