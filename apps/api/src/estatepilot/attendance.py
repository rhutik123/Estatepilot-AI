"""Attendance tracking with live camera selfie validation, GPS, and admin review."""

import base64
import binascii
from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import select

from estatepilot.auth import DB, Actor, Admin
from estatepilot.models import AttendanceRecord, Audit, Project, User
from estatepilot.rbac import require_project_access

router = APIRouter(prefix="/api/v1/attendance")

MAX_PHOTO_BYTES = 500 * 1024  # 500 KB cap for live selfie uploads
AttendanceAction = Literal["check_in", "check_out"]
AttendanceStatus = Literal["pending", "approved", "flagged", "rejected"]
ReviewDecision = Literal["approved", "flagged", "rejected"]


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _decode_photo(raw_b64: str) -> tuple[bytes, str]:
    payload = raw_b64.strip()
    if "," in payload and payload.startswith("data:"):
        payload = payload.split(",", 1)[1]
    try:
        data = base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(422, "Invalid photo encoding") from None
    if not data:
        raise HTTPException(422, "Photo payload is empty")
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(413, "Photo exceeds 500 KB limit")
    if data.startswith(b"\xff\xd8\xff"):
        return data, "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return data, "image/png"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return data, "image/webp"
    raise HTTPException(422, "Photo must be a valid JPEG, PNG, or WebP image")


def _serialize(rec: AttendanceRecord, username: str = "", project_name: str = "") -> dict:
    return {
        "id": rec.id,
        "user_id": rec.user_id,
        "username": username,
        "project_id": rec.project_id,
        "project_name": project_name,
        "action": rec.action,
        "recorded_at": rec.recorded_at,
        "latitude": rec.latitude,
        "longitude": rec.longitude,
        "accuracy_m": rec.accuracy_m,
        "has_photo": bool(rec.photo_data),
        "status": rec.status,
        "notes": rec.notes,
        "review_note": rec.review_note,
        "reviewed_at": rec.reviewed_at,
    }


class MarkAttendanceInput(BaseModel):
    action: AttendanceAction
    project_id: UUID | None = None
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=50000)
    photo_base64: str | None = Field(default=None, max_length=750_000)
    notes: str = Field(default="", max_length=300)


@router.post("/mark", status_code=201)
def mark_attendance(data: MarkAttendanceInput, db: DB, actor: Actor):
    project_name = ""
    if data.project_id:
        project = db.get(Project, data.project_id)
        if not project:
            raise HTTPException(404, "Project not found")
        require_project_access(db, actor, project.id)
        project_name = project.name

    photo_bytes: bytes | None = None
    photo_mime = ""
    if data.photo_base64:
        photo_bytes, photo_mime = _decode_photo(data.photo_base64)

    # Guard against accidental double-taps within 2 minutes
    cutoff = _utcnow() - timedelta(minutes=2)
    recent = db.scalar(
        select(AttendanceRecord).where(
            AttendanceRecord.user_id == actor.id,
            AttendanceRecord.action == data.action,
            AttendanceRecord.recorded_at >= cutoff,
        )
    )
    if recent:
        raise HTTPException(409, f"Duplicate {data.action.replace('_', ' ')} within 2 minutes")

    rec = AttendanceRecord(
        user_id=actor.id,
        project_id=data.project_id,
        action=data.action,
        latitude=data.latitude,
        longitude=data.longitude,
        accuracy_m=data.accuracy_m,
        photo_data=photo_bytes,
        photo_mime=photo_mime,
        status="pending",
        notes=data.notes.strip(),
    )
    db.add(rec)
    db.flush()
    db.add(
        Audit(
            actor_id=actor.id,
            entity="attendance_records",
            action=data.action,
            record_id=rec.id,
            after_data={
                "action": rec.action,
                "project_id": str(rec.project_id) if rec.project_id else None,
                "has_photo": bool(photo_bytes),
                "has_gps": data.latitude is not None and data.longitude is not None,
            },
        )
    )
    db.commit()
    return _serialize(rec, username=actor.username, project_name=project_name)


@router.get("/my")
def my_attendance(db: DB, actor: Actor):
    rows = db.scalars(
        select(AttendanceRecord)
        .where(AttendanceRecord.user_id == actor.id)
        .order_by(AttendanceRecord.recorded_at.desc())
        .limit(100)
    ).all()
    p_ids = {r.project_id for r in rows if r.project_id}
    projects = (
        {p.id: p.name for p in db.scalars(select(Project).where(Project.id.in_(p_ids))).all()}
        if p_ids
        else {}
    )
    return {
        "items": [_serialize(r, actor.username, projects.get(r.project_id, "")) for r in rows],
        "total": len(rows),
    }


@router.get("/admin")
def admin_attendance(
    db: DB,
    actor: Admin,
    status: AttendanceStatus | None = None,
    action: AttendanceAction | None = None,
    user_id: UUID | None = None,
):
    stmt = select(AttendanceRecord)
    if status:
        stmt = stmt.where(AttendanceRecord.status == status)
    if action:
        stmt = stmt.where(AttendanceRecord.action == action)
    if user_id:
        stmt = stmt.where(AttendanceRecord.user_id == user_id)
    rows = db.scalars(stmt.order_by(AttendanceRecord.recorded_at.desc()).limit(200)).all()
    if not rows:
        return {"items": [], "total": 0}
    users = {u.id: u.username for u in db.scalars(select(User).where(User.id.in_({r.user_id for r in rows}))).all()}
    p_ids = {r.project_id for r in rows if r.project_id}
    projects = (
        {p.id: p.name for p in db.scalars(select(Project).where(Project.id.in_(p_ids))).all()}
        if p_ids
        else {}
    )
    return {
        "items": [
            _serialize(r, users.get(r.user_id, ""), projects.get(r.project_id, "")) for r in rows
        ],
        "total": len(rows),
    }


@router.get("/{record_id}/photo")
def get_photo(record_id: UUID, db: DB, actor: Actor):
    rec = db.get(AttendanceRecord, record_id)
    if not rec:
        raise HTTPException(404, "Attendance record not found")
    if rec.user_id != actor.id and actor.role != "admin":
        raise HTTPException(403, "Not authorized to view this attendance photo")
    if not rec.photo_data:
        raise HTTPException(404, "No photo attached to this record")
    return Response(content=rec.photo_data, media_type=rec.photo_mime or "image/jpeg")


class ReviewInput(BaseModel):
    status: ReviewDecision
    note: str = Field(default="", max_length=300)


@router.post("/{record_id}/review")
def review_attendance(record_id: UUID, data: ReviewInput, db: DB, actor: Admin):
    rec = db.get(AttendanceRecord, record_id, with_for_update=True)
    if not rec:
        raise HTTPException(404, "Attendance record not found")
    before = {"status": rec.status, "review_note": rec.review_note}
    rec.status = data.status
    rec.review_note = data.note.strip()
    rec.reviewed_by_id = actor.id
    rec.reviewed_at = _utcnow()
    db.add(
        Audit(
            actor_id=actor.id,
            entity="attendance_records",
            action="attendance_reviewed",
            record_id=rec.id,
            before_data=before,
            after_data={"status": rec.status, "review_note": rec.review_note},
            reason=rec.review_note,
        )
    )
    db.commit()
    user = db.get(User, rec.user_id)
    project = db.get(Project, rec.project_id) if rec.project_id else None
    return _serialize(rec, user.username if user else "", project.name if project else "")
