"""Admin/Accounts-only vendor bill repository with non-blocking OCR."""

import hashlib
import io
from datetime import UTC, datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field
from pypdf import PdfReader
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError

from estatepilot.auth import DB, Actor
from estatepilot.models import Audit, BillDocument, Project
from estatepilot.rbac import get_roles

router = APIRouter(prefix="/api/v1/bills")

MAX_BILL_BYTES = 5 * 1024 * 1024  # 5 MB
BillCategory = Literal["material", "labour", "utility", "marketing", "legal", "other"]
BillStatus = Literal["recorded", "verified", "archived"]


def _require_finance(db, actor) -> None:
    roles = get_roles(db, actor)
    if actor.role != "admin" and "admin" not in roles and "accounts" not in roles:
        raise HTTPException(403, "Accounts or Admin role required")


def _detect_mime(data: bytes) -> str:
    if data.startswith(b"%PDF"):
        return "application/pdf"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "image/webp"
    raise HTTPException(422, "Bill file must be a valid PDF, JPEG, PNG, or WebP document")


def _extract_text_non_blocking(data: bytes, mime: str) -> tuple[str, str]:
    """Best-effort text extraction. Never blocks or fails the bill upload."""
    if mime != "application/pdf":
        return "skipped", ""
    try:
        reader = PdfReader(io.BytesIO(data))
        pages = [(p.extract_text() or "").strip() for p in reader.pages[:10]]
        text = "\n".join(t for t in pages if t).strip()[:8000]
        if text:
            return "completed", text
        return "skipped", ""
    except Exception:  # noqa: BLE001
        return "failed", ""


def _serialize(bill: BillDocument, project_name: str = "") -> dict:
    return {
        "id": bill.id,
        "project_id": bill.project_id,
        "project_name": project_name,
        "vendor_name": bill.vendor_name,
        "category": bill.category,
        "invoice_number": bill.invoice_number,
        "amount_inr": bill.amount_inr,
        "bill_date": bill.bill_date,
        "filename": bill.filename,
        "mime_type": bill.mime_type,
        "ocr_status": bill.ocr_status,
        "ocr_text": bill.ocr_text,
        "notes": bill.notes,
        "status": bill.status,
        "created_at": bill.created_at,
    }


@router.get("")
def list_bills(
    db: DB,
    actor: Actor,
    project_id: UUID | None = None,
    category: BillCategory | None = None,
    status: BillStatus | None = None,
    q: str = "",
):
    _require_finance(db, actor)
    stmt = select(BillDocument)
    if project_id:
        stmt = stmt.where(BillDocument.project_id == project_id)
    if category:
        stmt = stmt.where(BillDocument.category == category)
    if status:
        stmt = stmt.where(BillDocument.status == status)
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                BillDocument.vendor_name.ilike(like),
                BillDocument.invoice_number.ilike(like),
                BillDocument.filename.ilike(like),
            )
        )
    rows = db.scalars(stmt.order_by(BillDocument.created_at.desc()).limit(200)).all()
    p_ids = {r.project_id for r in rows if r.project_id}
    projects = (
        {p.id: p.name for p in db.scalars(select(Project).where(Project.id.in_(p_ids))).all()}
        if p_ids
        else {}
    )
    return {
        "items": [_serialize(r, projects.get(r.project_id, "")) for r in rows],
        "total": len(rows),
    }


@router.post("", status_code=201)
async def upload_bill(
    db: DB,
    actor: Actor,
    file: Annotated[UploadFile, File(...)],
    vendor_name: Annotated[str, Form(min_length=1, max_length=160)],
    category: Annotated[BillCategory, Form()] = "other",
    amount_inr: Annotated[int, Form(ge=0)] = 0,
    invoice_number: Annotated[str, Form(max_length=80)] = "",
    bill_date: Annotated[str, Form()] = "",
    project_id: Annotated[str, Form()] = "",
    notes: Annotated[str, Form(max_length=400)] = "",
):
    _require_finance(db, actor)
    content = await file.read()
    if not content:
        raise HTTPException(422, "Uploaded file is empty")
    if len(content) > MAX_BILL_BYTES:
        raise HTTPException(413, "Bill file exceeds 5 MB limit")

    mime = _detect_mime(content)
    checksum = hashlib.sha256(content).hexdigest()
    if db.scalar(select(BillDocument).where(BillDocument.checksum == checksum)):
        raise HTTPException(409, "This exact bill file has already been uploaded")

    pid: UUID | None = None
    project_name = ""
    if project_id.strip():
        try:
            pid = UUID(project_id.strip())
        except ValueError:
            raise HTTPException(422, "Invalid project_id") from None
        proj = db.get(Project, pid)
        if not proj:
            raise HTTPException(404, "Project not found")
        project_name = proj.name

    parsed_date: datetime | None = None
    if bill_date.strip():
        try:
            raw_d = datetime.fromisoformat(bill_date.strip())
            parsed_date = raw_d if raw_d.tzinfo else raw_d.replace(tzinfo=UTC)
        except ValueError:
            raise HTTPException(422, "Invalid bill_date format") from None

    ocr_status, ocr_text = _extract_text_non_blocking(content, mime)
    bill = BillDocument(
        project_id=pid,
        uploaded_by_id=actor.id,
        vendor_name=vendor_name.strip(),
        category=category,
        invoice_number=invoice_number.strip(),
        amount_inr=amount_inr,
        bill_date=parsed_date,
        filename=(file.filename or "bill")[:200],
        mime_type=mime,
        checksum=checksum,
        content=content,
        ocr_status=ocr_status,
        ocr_text=ocr_text,
        notes=notes.strip(),
        status="recorded",
    )
    db.add(bill)
    try:
        db.flush()
        db.add(
            Audit(
                actor_id=actor.id,
                entity="bill_documents",
                action="insert",
                record_id=bill.id,
                after_data={
                    "vendor_name": bill.vendor_name,
                    "category": bill.category,
                    "amount_inr": bill.amount_inr,
                    "ocr_status": bill.ocr_status,
                },
            )
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Duplicate bill document") from None

    return _serialize(bill, project_name)


@router.get("/{bill_id}/file")
def download_bill(bill_id: UUID, db: DB, actor: Actor):
    _require_finance(db, actor)
    bill = db.get(BillDocument, bill_id)
    if not bill:
        raise HTTPException(404, "Bill not found")
    return Response(
        content=bill.content,
        media_type=bill.mime_type,
        headers={"Content-Disposition": f'inline; filename="{bill.filename}"'},
    )


class BillUpdate(BaseModel):
    vendor_name: str | None = Field(default=None, min_length=1, max_length=160)
    category: BillCategory | None = None
    invoice_number: str | None = Field(default=None, max_length=80)
    amount_inr: int | None = Field(default=None, ge=0)
    status: BillStatus | None = None
    notes: str | None = Field(default=None, max_length=400)


@router.patch("/{bill_id}")
def update_bill(bill_id: UUID, data: BillUpdate, db: DB, actor: Actor):
    _require_finance(db, actor)
    bill = db.get(BillDocument, bill_id, with_for_update=True)
    if not bill:
        raise HTTPException(404, "Bill not found")
    before = {"status": bill.status, "amount_inr": bill.amount_inr, "vendor_name": bill.vendor_name}
    for field in ("vendor_name", "category", "invoice_number", "amount_inr", "status", "notes"):
        val = getattr(data, field)
        if val is not None:
            setattr(bill, field, val.strip() if isinstance(val, str) else val)
    db.add(
        Audit(
            actor_id=actor.id,
            entity="bill_documents",
            action="update",
            record_id=bill.id,
            before_data=before,
            after_data={"status": bill.status, "amount_inr": bill.amount_inr, "vendor_name": bill.vendor_name},
        )
    )
    db.commit()
    project = db.get(Project, bill.project_id) if bill.project_id else None
    return _serialize(bill, project.name if project else "")
