"""Single document per task. Reclaim abandoned work after a bounded lease."""

from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy import and_, or_, select

from estatepilot.knowledge import index
from estatepilot.models import Document


def consume(db):
    cutoff = datetime.now(UTC) - timedelta(minutes=45)
    doc = db.scalar(
        select(Document)
        .where(
            or_(
                Document.status == "queued",
                and_(Document.status == "processing", Document.updated_at < cutoff),
            )
        )
        .order_by(Document.updated_at)
        .with_for_update(skip_locked=True)
        .limit(1)
    )
    if doc is None:
        db.rollback()
        return "empty"
    key = doc.id
    doc.status = "processing"
    doc.updated_at = datetime.now(UTC)
    db.commit()
    try:
        doc = db.get(Document, key, with_for_update=True)
        index(db, doc)
        return "ready"
    except Exception as exc:  # noqa: BLE001 - task boundary, never persist raw parser errors
        db.rollback()
        doc = db.get(Document, key, with_for_update=True)
        doc.status = "failed"
        doc.error = (
            exc.detail if isinstance(exc, HTTPException) else "Indexing failed. Review and retry."
        )
        db.commit()
        return "failed"
