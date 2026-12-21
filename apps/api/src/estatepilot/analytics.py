"""Aggregate authorized, non-archived leads without transferring contact rows."""

from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import AwareDatetime
from sqlalchemy import func, select

from estatepilot.auth import DB, Actor
from estatepilot.crm import scope
from estatepilot.models import Lead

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
    query = scope(actor).with_only_columns(
        Lead.stage, Lead.owner_id, Lead.project_id, Lead.next_followup
    )
    for column, value in [(Lead.owner_id, owner), (Lead.project_id, project), (Lead.stage, stage)]:
        if value is not None:
            query = query.where(column == value)
    if since:
        query = query.where(Lead.created_at >= since)
    rows = query.subquery().c
    active = rows.stage.not_in(["won", "lost"])
    won = func.count().filter(rows.stage == "won")
    total, opened, closed, due, overdue = db.execute(
        select(
            func.count(),
            func.count().filter(active),
            won,
            func.count().filter(active, rows.next_followup >= start, rows.next_followup < end),
            func.count().filter(active, rows.next_followup < datetime.now(UTC)),
        )
    ).one()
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
        "stages": stages,
        "projects": projects,
        "owners": owners,
    }
