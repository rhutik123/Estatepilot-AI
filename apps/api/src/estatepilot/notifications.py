"""Per-user in-app notifications synced idempotently from CRM state."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert

from estatepilot.auth import DB, Actor
from estatepilot.crm import scope
from estatepilot.models import AgentRun, Lead, Message, Notification, Task

router = APIRouter(prefix="/api/v1/notifications")


def _insert_once(db, values: dict) -> None:
    stmt = (
        insert(Notification)
        .values(**values)
        .on_conflict_do_nothing(index_elements=[Notification.dedupe_key])
    )
    db.execute(stmt)


def sync_notifications(db, actor) -> None:
    now = datetime.now(UTC)
    visible = scope(actor).with_only_columns(Lead.id, Lead.name, Lead.stage).subquery()

    overdue = db.execute(
        select(Task.id, Task.lead_id, Task.channel, Task.body, Task.due, visible.c.name)
        .join(visible, Task.lead_id == visible.c.id)
        .where(
            visible.c.stage.not_in(["won", "lost"]),
            Task.status.in_(["pending", "due"]),
            Task.due < now,
        )
        .order_by(Task.due.asc())
        .limit(15)
    ).all()
    for task_id, lead_id, channel, body, due, name in overdue:
        _insert_once(
            db,
            {
                "user_id": actor.id,
                "kind": "overdue_task",
                "title": f"Overdue {channel}: {name}",
                "detail": (body or "")[:160],
                "link_kind": "tasks",
                "link_id": lead_id,
                "dedupe_key": f"overdue:{actor.id}:{task_id}:{due.date().isoformat()}",
            },
        )

    pending = db.execute(
        select(AgentRun.id, AgentRun.lead_id, AgentRun.tool, visible.c.name)
        .join(visible, AgentRun.lead_id == visible.c.id)
        .where(AgentRun.actor_id == actor.id, AgentRun.status == "pending")
        .order_by(AgentRun.created_at.desc())
        .limit(10)
    ).all()
    for run_id, lead_id, tool, name in pending:
        _insert_once(
            db,
            {
                "user_id": actor.id,
                "kind": "pending_approval",
                "title": f"Approval pending: {name}",
                "detail": tool.replace("_", " "),
                "link_kind": "leads",
                "link_id": lead_id,
                "dedupe_key": f"approval:{actor.id}:{run_id}",
            },
        )

    since = now - timedelta(days=7)
    inbound = db.execute(
        select(Message.id, Message.lead_id, Message.body, visible.c.name)
        .join(visible, Message.lead_id == visible.c.id)
        .where(Message.direction == "inbound", Message.created_at >= since)
        .order_by(Message.created_at.desc())
        .limit(10)
    ).all()
    for msg_id, lead_id, body, name in inbound:
        _insert_once(
            db,
            {
                "user_id": actor.id,
                "kind": "inbound_reply",
                "title": f"Reply received: {name}",
                "detail": (body or "")[:160],
                "link_kind": "leads",
                "link_id": lead_id,
                "dedupe_key": f"reply:{actor.id}:{msg_id}",
            },
        )
    db.commit()


@router.get("")
def list_notifications(
    db: DB,
    actor: Actor,
    unread_only: bool = False,
    offset: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=50),
):
    sync_notifications(db, actor)
    base = select(Notification).where(Notification.user_id == actor.id)
    unread = db.scalar(
        select(func.count()).select_from(
            base.where(Notification.read_at.is_(None)).subquery()
        )
    )
    query = base.where(Notification.read_at.is_(None)) if unread_only else base
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(
        query.order_by(Notification.created_at.desc(), Notification.id)
        .offset(offset)
        .limit(limit)
    ).all()
    return {
        "unread": unread or 0,
        "total": total or 0,
        "items": [
            {
                "id": r.id,
                "kind": r.kind,
                "title": r.title,
                "detail": r.detail,
                "link_kind": r.link_kind,
                "link_id": r.link_id,
                "read_at": r.read_at,
                "created_at": r.created_at,
            }
            for r in rows
        ],
    }


@router.post("/{key}/read")
def mark_read(key: UUID, db: DB, actor: Actor):
    row = db.scalar(
        select(Notification).where(Notification.id == key, Notification.user_id == actor.id)
    )
    if not row:
        raise HTTPException(404, "Notification not found")
    if row.read_at is None:
        row.read_at = datetime.now(UTC)
        db.commit()
    return {"ok": True}


@router.post("/read-all")
def mark_all_read(db: DB, actor: Actor):
    db.execute(
        update(Notification)
        .where(Notification.user_id == actor.id, Notification.read_at.is_(None))
        .values(read_at=datetime.now(UTC))
    )
    db.commit()
    return {"ok": True}
