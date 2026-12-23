"""Customers, flat holds, bookings with approval workflow, and loan tracking."""

from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import or_, select

from estatepilot.auth import DB, Actor, Admin
from estatepilot.models import Audit, Booking, Customer, FlatHold, Lead, LoanRecord, Project, Unit
from estatepilot.rbac import get_project_scope, require_project_access

router = APIRouter(prefix="/api/v1/bookings")

HoldStatus = Literal["active", "released", "expired", "converted"]
BookingStatus = Literal["pending_approval", "approved", "rejected", "cancelled"]
LoanStatus = Literal["applied", "in_review", "sanctioned", "disbursed", "rejected"]
PaymentMode = Literal["bank_transfer", "cheque", "upi", "home_loan", "cash_recorded"]


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)


def _serialize_customer(c: Customer) -> dict:
    return {
        "id": c.id,
        "lead_id": c.lead_id,
        "project_id": c.project_id,
        "owner_id": c.owner_id,
        "full_name": c.full_name,
        "phone": c.phone,
        "email": c.email,
        "address": c.address,
        "pan_last4": c.pan_last4,
        "notes": c.notes,
        "archived": c.archived,
        "created_at": c.created_at,
    }


def _serialize_hold(h: FlatHold, unit: Unit | None, customer: Customer | None) -> dict:
    return {
        "id": h.id,
        "unit_id": h.unit_id,
        "unit_label": f"{unit.building}-{unit.number}" if unit else "",
        "project_id": unit.project_id if unit else None,
        "customer_id": h.customer_id,
        "customer_name": customer.full_name if customer else "",
        "lead_id": h.lead_id,
        "status": h.status,
        "expires_at": h.expires_at,
        "notes": h.notes,
        "release_reason": h.release_reason,
        "released_at": h.released_at,
        "created_at": h.created_at,
    }


def _serialize_booking(b: Booking, unit: Unit | None, customer: Customer | None) -> dict:
    return {
        "id": b.id,
        "unit_id": b.unit_id,
        "unit_label": f"{unit.building}-{unit.number}" if unit else "",
        "project_id": b.project_id,
        "customer_id": b.customer_id,
        "customer_name": customer.full_name if customer else "",
        "lead_id": b.lead_id,
        "status": b.status,
        "agreed_price_inr": b.agreed_price_inr,
        "token_amount_inr": b.token_amount_inr,
        "payment_mode": b.payment_mode,
        "booking_date": b.booking_date,
        "notes": b.notes,
        "decision_reason": b.decision_reason,
        "decided_at": b.decided_at,
        "created_at": b.created_at,
    }


def _serialize_loan(loan: LoanRecord, customer: Customer | None) -> dict:
    return {
        "id": loan.id,
        "booking_id": loan.booking_id,
        "customer_id": loan.customer_id,
        "customer_name": customer.full_name if customer else "",
        "bank_name": loan.bank_name,
        "loan_amount_inr": loan.loan_amount_inr,
        "status": loan.status,
        "application_ref": loan.application_ref,
        "sanctioned_at": loan.sanctioned_at,
        "disbursed_at": loan.disbursed_at,
        "notes": loan.notes,
        "created_at": loan.created_at,
    }


# ---------------------------------------------------------------------------
# Customers
# ---------------------------------------------------------------------------


@router.get("/customers")
def list_customers(db: DB, actor: Actor, q: str = "", project_id: UUID | None = None):
    stmt = select(Customer).where(Customer.archived.is_(False))
    scope = get_project_scope(db, actor)
    if scope is not None:
        stmt = stmt.where(or_(Customer.project_id.in_(scope), Customer.owner_id == actor.id))
    if project_id:
        require_project_access(db, actor, project_id)
        stmt = stmt.where(Customer.project_id == project_id)
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Customer.full_name.ilike(like), Customer.phone.ilike(like)))
    rows = db.scalars(stmt.order_by(Customer.created_at.desc()).limit(200)).all()
    return {"items": [_serialize_customer(c) for c in rows], "total": len(rows)}


class CustomerInput(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    phone: str = Field(default="", max_length=40)
    email: str = Field(default="", max_length=120)
    address: str = Field(default="", max_length=300)
    pan_last4: str = Field(default="", max_length=4)
    notes: str = Field(default="", max_length=500)
    lead_id: UUID | None = None
    project_id: UUID | None = None


@router.post("/customers", status_code=201)
def create_customer(data: CustomerInput, db: DB, actor: Actor):
    project_id = data.project_id
    if data.lead_id:
        lead = db.get(Lead, data.lead_id)
        if not lead:
            raise HTTPException(404, "Lead not found")
        existing = db.scalar(select(Customer).where(Customer.lead_id == data.lead_id))
        if existing:
            return _serialize_customer(existing)
        project_id = project_id or lead.project_id
    if project_id:
        if not db.get(Project, project_id):
            raise HTTPException(404, "Project not found")
        require_project_access(db, actor, project_id)

    customer = Customer(
        lead_id=data.lead_id,
        project_id=project_id,
        owner_id=actor.id,
        full_name=data.full_name.strip(),
        phone=data.phone.strip(),
        email=data.email.strip(),
        address=data.address.strip(),
        pan_last4=data.pan_last4.strip().upper(),
        notes=data.notes.strip(),
    )
    db.add(customer)
    db.flush()
    db.add(
        Audit(
            actor_id=actor.id,
            entity="customers",
            action="insert",
            record_id=customer.id,
            after_data={"full_name": customer.full_name, "project_id": str(project_id) if project_id else None},
        )
    )
    db.commit()
    return _serialize_customer(customer)


class CustomerUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = Field(default=None, max_length=120)
    address: str | None = Field(default=None, max_length=300)
    pan_last4: str | None = Field(default=None, max_length=4)
    notes: str | None = Field(default=None, max_length=500)


@router.patch("/customers/{customer_id}")
def update_customer(customer_id: UUID, data: CustomerUpdate, db: DB, actor: Actor):
    customer = db.get(Customer, customer_id, with_for_update=True)
    if not customer:
        raise HTTPException(404, "Customer not found")
    if customer.project_id:
        require_project_access(db, actor, customer.project_id)
    before = {"full_name": customer.full_name, "phone": customer.phone, "email": customer.email}
    for field in ("full_name", "phone", "email", "address", "pan_last4", "notes"):
        val = getattr(data, field)
        if val is not None:
            setattr(customer, field, val.strip().upper() if field == "pan_last4" else val.strip())
    db.add(
        Audit(
            actor_id=actor.id,
            entity="customers",
            action="update",
            record_id=customer.id,
            before_data=before,
            after_data={"full_name": customer.full_name, "phone": customer.phone, "email": customer.email},
        )
    )
    db.commit()
    return _serialize_customer(customer)


# ---------------------------------------------------------------------------
# Flat Holds
# ---------------------------------------------------------------------------


@router.get("/holds")
def list_holds(db: DB, actor: Actor, status: HoldStatus | None = None, project_id: UUID | None = None):
    stmt = select(FlatHold)
    if status:
        stmt = stmt.where(FlatHold.status == status)
    holds = db.scalars(stmt.order_by(FlatHold.created_at.desc()).limit(200)).all()
    if not holds:
        return {"items": [], "total": 0}

    units = {u.id: u for u in db.scalars(select(Unit).where(Unit.id.in_({h.unit_id for h in holds}))).all()}
    customers = {
        c.id: c for c in db.scalars(select(Customer).where(Customer.id.in_({h.customer_id for h in holds}))).all()
    }
    scope = get_project_scope(db, actor)
    items = []
    for h in holds:
        u = units.get(h.unit_id)
        if project_id and (not u or u.project_id != project_id):
            continue
        if scope is not None and (not u or u.project_id not in scope):
            continue
        items.append(_serialize_hold(h, u, customers.get(h.customer_id)))
    return {"items": items, "total": len(items)}


class HoldInput(BaseModel):
    unit_id: UUID
    customer_id: UUID
    hold_hours: int = Field(default=48, ge=1, le=336)
    notes: str = Field(default="", max_length=400)


@router.post("/holds", status_code=201)
def create_hold(data: HoldInput, db: DB, actor: Actor):
    unit = db.get(Unit, data.unit_id, with_for_update=True)
    if not unit:
        raise HTTPException(404, "Unit not found")
    require_project_access(db, actor, unit.project_id)

    customer = db.get(Customer, data.customer_id)
    if not customer:
        raise HTTPException(404, "Customer not found")

    now = _utcnow()
    # Auto-expire any stale active hold on this unit before checking availability
    if unit.status == "on_hold" and unit.hold_expires_at and _as_utc(unit.hold_expires_at) <= now:
        for stale in db.scalars(
            select(FlatHold).where(FlatHold.unit_id == unit.id, FlatHold.status == "active")
        ).all():
            stale.status = "expired"
        unit.status = "available"
        unit.hold_expires_at = None

    if unit.status != "available":
        raise HTTPException(409, f"Unit is not available for hold (current status: {unit.status})")

    expires_at = now + timedelta(hours=data.hold_hours)
    hold = FlatHold(
        unit_id=unit.id,
        customer_id=customer.id,
        lead_id=customer.lead_id,
        requested_by_id=actor.id,
        status="active",
        expires_at=expires_at,
        notes=data.notes.strip(),
    )
    before = {"status": unit.status}
    unit.status = "on_hold"
    unit.hold_expires_at = expires_at
    unit.status_reason = f"Held for {customer.full_name}"
    db.add(hold)
    db.flush()
    db.add(
        Audit(
            actor_id=actor.id,
            entity="flat_holds",
            action="hold_created",
            record_id=hold.id,
            before_data=before,
            after_data={"unit_id": str(unit.id), "status": "on_hold", "expires_at": expires_at.isoformat()},
        )
    )
    db.commit()
    return _serialize_hold(hold, unit, customer)


class ReasonInput(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


@router.post("/holds/{hold_id}/release")
def release_hold(hold_id: UUID, data: ReasonInput, db: DB, actor: Actor):
    hold = db.get(FlatHold, hold_id, with_for_update=True)
    if not hold:
        raise HTTPException(404, "Hold not found")
    unit = db.get(Unit, hold.unit_id, with_for_update=True)
    if unit:
        require_project_access(db, actor, unit.project_id)
    if hold.status != "active":
        raise HTTPException(409, f"Hold cannot be released from status '{hold.status}'")

    now = _utcnow()
    hold.status = "released"
    hold.release_reason = data.reason.strip()
    hold.released_by_id = actor.id
    hold.released_at = now
    if unit and unit.status == "on_hold":
        unit.status = "available"
        unit.hold_expires_at = None
        unit.status_reason = f"Hold released: {hold.release_reason}"

    db.add(
        Audit(
            actor_id=actor.id,
            entity="flat_holds",
            action="hold_released",
            record_id=hold.id,
            before_data={"status": "active"},
            after_data={"status": "released"},
            reason=hold.release_reason,
        )
    )
    db.commit()
    customer = db.get(Customer, hold.customer_id)
    return _serialize_hold(hold, unit, customer)


@router.post("/holds/expire-overdue")
def expire_overdue_holds(db: DB, actor: Admin):
    now = _utcnow()
    expired_holds = db.scalars(
        select(FlatHold).where(FlatHold.status == "active", FlatHold.expires_at <= now).with_for_update()
    ).all()
    count = 0
    for hold in expired_holds:
        hold.status = "expired"
        unit = db.get(Unit, hold.unit_id, with_for_update=True)
        if unit and unit.status == "on_hold":
            unit.status = "available"
            unit.hold_expires_at = None
            unit.status_reason = "Hold expired automatically"
        db.add(
            Audit(
                actor_id=actor.id,
                entity="flat_holds",
                action="hold_expired",
                record_id=hold.id,
                before_data={"status": "active"},
                after_data={"status": "expired"},
            )
        )
        count += 1
    db.commit()
    return {"expired": count}


# ---------------------------------------------------------------------------
# Bookings & Approval Workflow
# ---------------------------------------------------------------------------


@router.get("")
def list_bookings(db: DB, actor: Actor, status: BookingStatus | None = None, project_id: UUID | None = None):
    stmt = select(Booking)
    scope = get_project_scope(db, actor)
    if scope is not None:
        stmt = stmt.where(Booking.project_id.in_(scope))
    if project_id:
        require_project_access(db, actor, project_id)
        stmt = stmt.where(Booking.project_id == project_id)
    if status:
        stmt = stmt.where(Booking.status == status)
    rows = db.scalars(stmt.order_by(Booking.created_at.desc()).limit(200)).all()
    if not rows:
        return {"items": [], "total": 0}

    units = {u.id: u for u in db.scalars(select(Unit).where(Unit.id.in_({b.unit_id for b in rows}))).all()}
    customers = {
        c.id: c for c in db.scalars(select(Customer).where(Customer.id.in_({b.customer_id for b in rows}))).all()
    }
    return {
        "items": [_serialize_booking(b, units.get(b.unit_id), customers.get(b.customer_id)) for b in rows],
        "total": len(rows),
    }


class BookingInput(BaseModel):
    unit_id: UUID
    customer_id: UUID
    agreed_price_inr: int = Field(gt=0)
    token_amount_inr: int = Field(default=0, ge=0)
    payment_mode: PaymentMode = "bank_transfer"
    notes: str = Field(default="", max_length=500)


@router.post("", status_code=201)
def create_booking(data: BookingInput, db: DB, actor: Actor):
    unit = db.get(Unit, data.unit_id, with_for_update=True)
    if not unit:
        raise HTTPException(404, "Unit not found")
    require_project_access(db, actor, unit.project_id)

    customer = db.get(Customer, data.customer_id)
    if not customer:
        raise HTTPException(404, "Customer not found")

    active_hold = db.scalar(
        select(FlatHold).where(FlatHold.unit_id == unit.id, FlatHold.status == "active").with_for_update()
    )
    if unit.status == "available":
        pass
    elif unit.status == "on_hold" and active_hold and active_hold.customer_id == customer.id:
        active_hold.status = "converted"
    else:
        raise HTTPException(
            409,
            f"Unit cannot be booked from status '{unit.status}'"
            + (" (held by another customer)" if unit.status == "on_hold" else ""),
        )

    before_unit = {"status": unit.status}
    booking = Booking(
        unit_id=unit.id,
        customer_id=customer.id,
        lead_id=customer.lead_id,
        project_id=unit.project_id,
        requested_by_id=actor.id,
        status="pending_approval",
        agreed_price_inr=data.agreed_price_inr,
        token_amount_inr=data.token_amount_inr,
        payment_mode=data.payment_mode,
        notes=data.notes.strip(),
    )
    unit.status = "booking_pending_approval"
    unit.hold_expires_at = None
    unit.status_reason = f"Booking pending approval for {customer.full_name}"
    db.add(booking)
    db.flush()
    db.add(
        Audit(
            actor_id=actor.id,
            entity="bookings",
            action="booking_requested",
            record_id=booking.id,
            before_data=before_unit,
            after_data={
                "unit_id": str(unit.id),
                "status": "pending_approval",
                "agreed_price_inr": booking.agreed_price_inr,
            },
        )
    )
    db.commit()
    return _serialize_booking(booking, unit, customer)


class OptionalReason(BaseModel):
    reason: str = Field(default="", max_length=300)


@router.post("/{booking_id}/approve")
def approve_booking(booking_id: UUID, data: OptionalReason, db: DB, actor: Admin):
    booking = db.get(Booking, booking_id, with_for_update=True)
    if not booking:
        raise HTTPException(404, "Booking not found")
    if booking.status != "pending_approval":
        raise HTTPException(409, f"Booking cannot be approved from status '{booking.status}'")

    unit = db.get(Unit, booking.unit_id, with_for_update=True)
    booking.status = "approved"
    booking.approved_by_id = actor.id
    booking.decision_reason = data.reason.strip()
    booking.decided_at = _utcnow()
    if unit:
        unit.status = "booked"
        unit.status_reason = "Booking approved"
    db.add(
        Audit(
            actor_id=actor.id,
            entity="bookings",
            action="booking_approved",
            record_id=booking.id,
            before_data={"status": "pending_approval"},
            after_data={"status": "approved", "unit_status": "booked"},
            reason=booking.decision_reason,
        )
    )
    db.commit()
    customer = db.get(Customer, booking.customer_id)
    return _serialize_booking(booking, unit, customer)


@router.post("/{booking_id}/reject")
def reject_booking(booking_id: UUID, data: ReasonInput, db: DB, actor: Admin):
    booking = db.get(Booking, booking_id, with_for_update=True)
    if not booking:
        raise HTTPException(404, "Booking not found")
    if booking.status != "pending_approval":
        raise HTTPException(409, f"Booking cannot be rejected from status '{booking.status}'")

    unit = db.get(Unit, booking.unit_id, with_for_update=True)
    booking.status = "rejected"
    booking.approved_by_id = actor.id
    booking.decision_reason = data.reason.strip()
    booking.decided_at = _utcnow()
    if unit and unit.status == "booking_pending_approval":
        unit.status = "available"
        unit.status_reason = f"Booking rejected: {booking.decision_reason}"
    db.add(
        Audit(
            actor_id=actor.id,
            entity="bookings",
            action="booking_rejected",
            record_id=booking.id,
            before_data={"status": "pending_approval"},
            after_data={"status": "rejected", "unit_status": "available"},
            reason=booking.decision_reason,
        )
    )
    db.commit()
    customer = db.get(Customer, booking.customer_id)
    return _serialize_booking(booking, unit, customer)


@router.post("/{booking_id}/cancel")
def cancel_booking(booking_id: UUID, data: ReasonInput, db: DB, actor: Admin):
    booking = db.get(Booking, booking_id, with_for_update=True)
    if not booking:
        raise HTTPException(404, "Booking not found")
    if booking.status not in ("pending_approval", "approved"):
        raise HTTPException(409, f"Booking cannot be cancelled from status '{booking.status}'")

    before_status = booking.status
    unit = db.get(Unit, booking.unit_id, with_for_update=True)
    booking.status = "cancelled"
    booking.decision_reason = data.reason.strip()
    booking.decided_at = _utcnow()
    if unit and unit.status in ("booking_pending_approval", "booked"):
        unit.status = "available"
        unit.status_reason = f"Booking cancelled: {booking.decision_reason}"
    db.add(
        Audit(
            actor_id=actor.id,
            entity="bookings",
            action="booking_cancelled",
            record_id=booking.id,
            before_data={"status": before_status},
            after_data={"status": "cancelled", "unit_status": "available"},
            reason=booking.decision_reason,
        )
    )
    db.commit()
    customer = db.get(Customer, booking.customer_id)
    return _serialize_booking(booking, unit, customer)


# ---------------------------------------------------------------------------
# Loans
# ---------------------------------------------------------------------------


@router.get("/loans")
def list_loans(db: DB, actor: Actor, booking_id: UUID | None = None):
    stmt = select(LoanRecord)
    if booking_id:
        stmt = stmt.where(LoanRecord.booking_id == booking_id)
    loans = db.scalars(stmt.order_by(LoanRecord.created_at.desc()).limit(200)).all()
    if not loans:
        return {"items": [], "total": 0}
    bookings = {
        b.id: b for b in db.scalars(select(Booking).where(Booking.id.in_({ln.booking_id for ln in loans}))).all()
    }
    customers = {
        c.id: c for c in db.scalars(select(Customer).where(Customer.id.in_({ln.customer_id for ln in loans}))).all()
    }
    scope = get_project_scope(db, actor)
    items = []
    for ln in loans:
        b = bookings.get(ln.booking_id)
        if scope is not None and (not b or b.project_id not in scope):
            continue
        items.append(_serialize_loan(ln, customers.get(ln.customer_id)))
    return {"items": items, "total": len(items)}


class LoanInput(BaseModel):
    booking_id: UUID
    bank_name: str = Field(min_length=2, max_length=120)
    loan_amount_inr: int = Field(gt=0)
    application_ref: str = Field(default="", max_length=80)
    notes: str = Field(default="", max_length=400)


@router.post("/loans", status_code=201)
def create_loan(data: LoanInput, db: DB, actor: Actor):
    booking = db.get(Booking, data.booking_id)
    if not booking:
        raise HTTPException(404, "Booking not found")
    require_project_access(db, actor, booking.project_id)
    loan = LoanRecord(
        booking_id=booking.id,
        customer_id=booking.customer_id,
        bank_name=data.bank_name.strip(),
        loan_amount_inr=data.loan_amount_inr,
        status="applied",
        application_ref=data.application_ref.strip(),
        notes=data.notes.strip(),
    )
    db.add(loan)
    db.flush()
    db.add(
        Audit(
            actor_id=actor.id,
            entity="loan_records",
            action="insert",
            record_id=loan.id,
            after_data={"booking_id": str(booking.id), "bank_name": loan.bank_name, "amount": loan.loan_amount_inr},
        )
    )
    db.commit()
    customer = db.get(Customer, loan.customer_id)
    return _serialize_loan(loan, customer)


class LoanUpdate(BaseModel):
    status: LoanStatus | None = None
    application_ref: str | None = Field(default=None, max_length=80)
    notes: str | None = Field(default=None, max_length=400)


@router.patch("/loans/{loan_id}")
def update_loan(loan_id: UUID, data: LoanUpdate, db: DB, actor: Actor):
    loan = db.get(LoanRecord, loan_id, with_for_update=True)
    if not loan:
        raise HTTPException(404, "Loan record not found")
    booking = db.get(Booking, loan.booking_id)
    if booking:
        require_project_access(db, actor, booking.project_id)
    before = {"status": loan.status, "application_ref": loan.application_ref}
    now = _utcnow()
    if data.status is not None:
        loan.status = data.status
        if data.status == "sanctioned" and not loan.sanctioned_at:
            loan.sanctioned_at = now
        if data.status == "disbursed" and not loan.disbursed_at:
            loan.disbursed_at = now
    if data.application_ref is not None:
        loan.application_ref = data.application_ref.strip()
    if data.notes is not None:
        loan.notes = data.notes.strip()
    db.add(
        Audit(
            actor_id=actor.id,
            entity="loan_records",
            action="update",
            record_id=loan.id,
            before_data=before,
            after_data={"status": loan.status, "application_ref": loan.application_ref},
        )
    )
    db.commit()
    customer = db.get(Customer, loan.customer_id)
    return _serialize_loan(loan, customer)
