"""Admin-only privacy, retention status, safe purge and archived-lead anonymization."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select, update

from estatepilot.auth import DB, Admin
from estatepilot.models import (
    Audit,
    ContactLink,
    Interaction,
    Lead,
    Login,
    Message,
    Notification,
    Task,
)

router = APIRouter(prefix="/api/v1/privacy")


class PurgeRequest(BaseModel):
    dry_run: bool = True
    notification_days: int = Field(default=90, ge=1, le=3650)


@router.get("/status")
def privacy_status(db: DB, actor: Admin, notification_days: int = 90):
    now = datetime.now(UTC)
    cutoff = now - timedelta(days=max(1, min(notification_days, 3650)))
    expired_sessions = db.scalar(
        select(func.count()).select_from(Login).where(Login.expires_at <= now)
    )
    old_read_notifications = db.scalar(
        select(func.count())
        .select_from(Notification)
        .where(Notification.read_at.is_not(None), Notification.read_at < cutoff)
    )
    archived_leads = db.scalar(
        select(func.count()).select_from(Lead).where(Lead.archived.is_(True))
    )
    anonymizable = db.scalar(
        select(func.count())
        .select_from(Lead)
        .where(Lead.archived.is_(True), ~Lead.name.startswith("Anonymized Lead "))
    )
    return {
        "expired_sessions": expired_sessions or 0,
        "old_read_notifications": old_read_notifications or 0,
        "notification_cutoff_days": max(1, min(notification_days, 3650)),
        "archived_leads": archived_leads or 0,
        "anonymizable_leads": anonymizable or 0,
        "auto_purge_enabled": False,
    }


@router.post("/purge")
def purge_ephemeral(data: PurgeRequest, db: DB, actor: Admin):
    now = datetime.now(UTC)
    cutoff = now - timedelta(days=data.notification_days)
    sessions_q = select(func.count()).select_from(Login).where(Login.expires_at <= now)
    notif_q = (
        select(func.count())
        .select_from(Notification)
        .where(Notification.read_at.is_not(None), Notification.read_at < cutoff)
    )
    sessions_count = db.scalar(sessions_q) or 0
    notif_count = db.scalar(notif_q) or 0
    if not data.dry_run:
        db.execute(delete(Login).where(Login.expires_at <= now))
        db.execute(
            delete(Notification).where(
                Notification.read_at.is_not(None), Notification.read_at < cutoff
            )
        )
        db.add(
            Audit(
                actor_id=actor.id,
                entity="privacy_purge",
                action="purge",
                record_id=None,
            )
        )
        db.commit()
    return {
        "dry_run": data.dry_run,
        "expired_sessions": sessions_count,
        "old_read_notifications": notif_count,
    }


@router.post("/leads/{lead_id}/anonymize")
def anonymize_lead(lead_id: UUID, db: DB, actor: Admin):
    lead = db.scalar(select(Lead).where(Lead.id == lead_id).with_for_update())
    if not lead:
        raise HTTPException(404, "Lead not found")
    if not lead.archived:
        raise HTTPException(409, "Archive the lead before anonymizing it")
    label = f"Anonymized Lead {str(lead.id)[:8]}"
    if lead.name == label and not lead.phone and not lead.email:
        return {"id": lead.id, "status": "already_anonymized"}

    lead.name = label
    lead.phone = ""
    lead.email = ""
    lead.notes = ""
    lead.requirements = ""
    lead.preferred_location = ""
    lead.consent_at = None
    lead.opted_out = True
    lead.paused = True
    lead.next_followup = None

    db.execute(
        update(Interaction).where(Interaction.lead_id == lead_id).values(notes="[redacted]")
    )
    db.execute(update(Message).where(Message.lead_id == lead_id).values(body="[redacted]"))
    db.execute(
        update(Task)
        .where(Task.lead_id == lead_id)
        .values(body="[redacted]", resolution="[redacted]")
    )
    db.execute(delete(ContactLink).where(ContactLink.lead_id == lead_id))
    db.execute(delete(Notification).where(Notification.link_id == lead_id))
    db.add(
        Audit(
            actor_id=actor.id,
            entity="leads",
            action="anonymize",
            record_id=lead.id,
        )
    )
    db.commit()
    return {"id": lead.id, "status": "anonymized"}
