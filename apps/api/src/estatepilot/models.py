from datetime import datetime
from typing import ClassVar
from uuid import UUID, uuid4

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    JSON,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    UniqueConstraint,
    event,
    func,
    insert,
    inspect,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session
from sqlalchemy.orm import mapped_column as col


class Base(DeclarativeBase):
    type_annotation_map: ClassVar = {datetime: DateTime(timezone=True)}


class Record(Base):
    __abstract__ = True
    id: Mapped[UUID] = col(primary_key=True, default=uuid4)
    created_at: Mapped[datetime] = col(server_default=func.now())
    updated_at: Mapped[datetime] = col(server_default=func.now(), onupdate=func.now())


class User(Record):
    active: Mapped[bool] = col(server_default="true")
    must_change_password: Mapped[bool] = col(server_default="false")
    __tablename__ = "users"
    username: Mapped[str] = col(unique=True)
    password_hash: Mapped[str]
    role: Mapped[str]
    __table_args__ = (CheckConstraint("role in ('admin','salesperson')"),)


class UserRole(Record):
    """Multi-role assignments per employee account."""

    __tablename__ = "user_roles"
    user_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    role: Mapped[str]
    __table_args__ = (
        UniqueConstraint("user_id", "role"),
        CheckConstraint("role in ('admin','sales','accounts','attendance')"),
    )


class UserPermission(Record):
    """Granular action permissions (view, create, edit, approve, archive, export)."""

    __tablename__ = "user_permissions"
    user_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    permission: Mapped[str]
    __table_args__ = (
        UniqueConstraint("user_id", "permission"),
        CheckConstraint("permission in ('view','create','edit','approve','archive','export')"),
    )


class UserProjectScope(Record):
    """Explicit project-level data isolation scopes for non-admin accounts."""

    __tablename__ = "user_project_scopes"
    user_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    project_id: Mapped[UUID] = col(ForeignKey("projects.id"), index=True)
    __table_args__ = (UniqueConstraint("user_id", "project_id"),)


class Login(Record):
    __tablename__ = "sessions"
    user_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    digest: Mapped[str] = col(unique=True)
    expires_at: Mapped[datetime] = col(index=True)


class Project(Record):
    __tablename__ = "projects"
    name: Mapped[str] = col(unique=True)
    location: Mapped[str] = col(index=True)
    amenities: Mapped[str]
    description: Mapped[str]
    status: Mapped[str] = col(server_default="active", index=True)
    is_demo: Mapped[bool] = col(default=True)
    __table_args__ = (CheckConstraint("status in ('active','inactive','completed','archived')"),)


class Site(Record):
    __tablename__ = "sites"
    project_id: Mapped[UUID] = col(ForeignKey("projects.id"), index=True)
    name: Mapped[str]
    address: Mapped[str] = col(server_default="")
    status: Mapped[str] = col(server_default="active")
    __table_args__ = (UniqueConstraint("project_id", "name"),)


class Building(Record):
    __tablename__ = "buildings"
    project_id: Mapped[UUID] = col(ForeignKey("projects.id"), index=True)
    site_id: Mapped[UUID] = col(ForeignKey("sites.id"), index=True)
    name: Mapped[str]
    status: Mapped[str] = col(server_default="active")
    __table_args__ = (UniqueConstraint("site_id", "name"),)


class Floor(Record):
    __tablename__ = "floors"
    building_id: Mapped[UUID] = col(ForeignKey("buildings.id"), index=True)
    number: Mapped[int]
    label: Mapped[str] = col(server_default="")
    __table_args__ = (UniqueConstraint("building_id", "number"),)


class Unit(Record):
    floor: Mapped[str] = col(server_default="")
    facing: Mapped[str] = col(server_default="")
    features: Mapped[str] = col(server_default="")
    base_price_inr: Mapped[int | None]
    status_reason: Mapped[str] = col(server_default="")
    hold_expires_at: Mapped[datetime | None]
    site_id: Mapped[UUID | None] = col(ForeignKey("sites.id"), index=True)
    building_id: Mapped[UUID | None] = col(ForeignKey("buildings.id"), index=True)
    floor_id: Mapped[UUID | None] = col(ForeignKey("floors.id"), index=True)
    __tablename__ = "units"
    project_id: Mapped[UUID] = col(ForeignKey("projects.id"), index=True)
    building: Mapped[str]
    number: Mapped[str]
    kind: Mapped[str]
    configuration: Mapped[str]
    area_sqft: Mapped[int]
    price_inr: Mapped[int] = col(index=True)
    status: Mapped[str] = col(index=True)
    last_verified_at: Mapped[datetime | None]
    is_demo: Mapped[bool] = col(default=True)
    __table_args__ = (
        UniqueConstraint("project_id", "building", "number"),
        CheckConstraint("price_inr > 0 and area_sqft > 0"),
        CheckConstraint("kind in ('residential','commercial')"),
        CheckConstraint(
            "status in ('available','on_hold','booking_pending_approval','booked','sold','blocked','unlisted')"
        ),
    )


class Lead(Record):
    archived: Mapped[bool] = col(server_default="false", index=True)
    phone: Mapped[str] = col(server_default="", index=True)
    email: Mapped[str] = col(server_default="")
    preferred_channel: Mapped[str] = col(server_default="call")
    preferred_location: Mapped[str] = col(server_default="")
    property_type: Mapped[str] = col(server_default="")
    configuration: Mapped[str] = col(server_default="")
    purpose: Mapped[str] = col(server_default="")
    timeline: Mapped[str] = col(server_default="")
    priority: Mapped[str] = col(server_default="normal")
    notes: Mapped[str] = col(server_default="")
    min_budget_inr: Mapped[int | None]
    __tablename__ = "leads"
    name: Mapped[str] = col(index=True)
    owner_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    project_id: Mapped[UUID | None] = col(ForeignKey("projects.id"), index=True)
    consent_at: Mapped[datetime | None]
    opted_out: Mapped[bool] = col(default=False, server_default="false")
    paused: Mapped[bool] = col(default=False, server_default="false")
    stage: Mapped[str] = col(index=True, default="new")
    source: Mapped[str]
    budget_inr: Mapped[int | None]
    requirements: Mapped[str]
    next_followup: Mapped[datetime | None] = col(index=True)
    is_demo: Mapped[bool] = col(default=True)
    __table_args__ = (
        CheckConstraint("budget_inr >= 0"),
        CheckConstraint(
            "stage in ('new','contacted','qualified','site_visit_scheduled','negotiation','won','lost','nurture')"
        ),
        Index("ix_leads_active_stage_created", "archived", "stage", "created_at"),
    )


class Interaction(Record):
    __tablename__ = "interactions"
    lead_id: Mapped[UUID] = col(ForeignKey("leads.id"), index=True)
    actor_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    outcome: Mapped[str]
    notes: Mapped[str]
    next_followup: Mapped[datetime | None]


class ImportJob(Record):
    __tablename__ = "import_jobs"
    actor_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    filename: Mapped[str]
    category: Mapped[str]
    accepted: Mapped[int]
    checksum: Mapped[str]


class Document(Record):
    status: Mapped[str] = col(server_default="ready", index=True)
    error: Mapped[str] = col(server_default="")
    __tablename__ = "documents"
    project_id: Mapped[UUID] = col(ForeignKey("projects.id"), index=True)
    actor_id: Mapped[UUID] = col(ForeignKey("users.id"))
    filename: Mapped[str]
    checksum: Mapped[str]
    version: Mapped[int]
    embedding_model: Mapped[str]
    content: Mapped[bytes]
    __table_args__ = (
        UniqueConstraint("project_id", "checksum"),
        UniqueConstraint("project_id", "filename", "version"),
    )


class Chunk(Record):
    __tablename__ = "document_chunks"
    document_id: Mapped[UUID] = col(ForeignKey("documents.id"), index=True)
    page: Mapped[int]
    content: Mapped[str]
    embedding: Mapped[list[float]] = col(Vector(384))


class AgentRun(Record):
    __tablename__ = "agent_runs"
    actor_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    lead_id: Mapped[UUID] = col(ForeignKey("leads.id"), index=True)
    tool: Mapped[str]
    status: Mapped[str]
    arguments: Mapped[dict] = col(JSON)
    snapshot: Mapped[datetime]


class Sequence(Record):
    __tablename__ = "sequences"
    name: Mapped[str] = col(unique=True)
    enabled: Mapped[bool]
    steps: Mapped[list] = col(JSON)


class Task(Record):
    visit_project_id: Mapped[UUID | None] = col(ForeignKey("projects.id"))
    resolution: Mapped[str] = col(server_default="")
    step_index: Mapped[int] = col(server_default="0")
    __table_args__ = (
        Index("ix_task_sequence_order", "lead_id", "sequence_id", "step_index", "status"),
        Index("ix_tasks_status_due", "status", "due"),
    )
    __tablename__ = "followup_tasks"
    lead_id: Mapped[UUID] = col(ForeignKey("leads.id"), index=True)
    sequence_id: Mapped[UUID | None] = col(ForeignKey("sequences.id"), index=True)
    due: Mapped[datetime] = col(index=True)
    channel: Mapped[str]
    body: Mapped[str]
    status: Mapped[str] = col(index=True, default="pending")
    attempts: Mapped[int] = col(default=0)
    dedupe: Mapped[str] = col(unique=True)


class Message(Record):
    __tablename__ = "messages"
    lead_id: Mapped[UUID] = col(ForeignKey("leads.id"), index=True)
    provider_id: Mapped[str] = col(unique=True)
    body: Mapped[str]
    direction: Mapped[str]
    status: Mapped[str]


class WebhookEvent(Record):
    __tablename__ = "webhook_events"
    event_key: Mapped[str] = col(unique=True)
    category: Mapped[str]
    status: Mapped[str]


class ContactLink(Record):
    __tablename__ = "contact_links"
    contact_digest: Mapped[str] = col(unique=True)
    lead_id: Mapped[UUID] = col(ForeignKey("leads.id"), index=True)


class Audit(Record):
    __tablename__ = "audit_logs"
    actor_id: Mapped[UUID | None] = col(ForeignKey("users.id"), index=True)
    action: Mapped[str]
    entity: Mapped[str]
    record_id: Mapped[UUID | None]
    before_data: Mapped[dict | None] = col(JSON)
    after_data: Mapped[dict | None] = col(JSON)
    reason: Mapped[str] = col(server_default="")
    __table_args__ = (Index("ix_audit_entity_action_created", "entity", "action", "created_at"),)


class Assignment(Record):
    __tablename__ = "lead_assignments"
    lead_id: Mapped[UUID] = col(ForeignKey("leads.id"), index=True)
    owner_id: Mapped[UUID] = col(ForeignKey("users.id"))
    actor_id: Mapped[UUID | None] = col(ForeignKey("users.id"))


class Review(Record):
    __tablename__ = "qualification_reviews"
    lead_id: Mapped[UUID] = col(ForeignKey("leads.id"), index=True)
    actor_id: Mapped[UUID] = col(ForeignKey("users.id"))
    decision: Mapped[str]
    snapshot: Mapped[dict] = col(JSON)


@event.listens_for(Session, "after_flush")
def assignment_changes(session, *_):
    for row in [*session.new, *session.dirty]:
        if isinstance(row, Lead) and inspect(row).attrs.owner_id.history.has_changes():
            session.connection().execute(
                insert(Assignment).values(
                    lead_id=row.id, owner_id=row.owner_id, actor_id=session.info.get("actor_id")
                )
            )


class DistinctPair(Record):
    __tablename__ = "distinct_leads"
    first: Mapped[UUID] = col(ForeignKey("leads.id"))
    second: Mapped[UUID] = col(ForeignKey("leads.id"))
    actor_id: Mapped[UUID] = col(ForeignKey("users.id"))
    __table_args__ = (UniqueConstraint("first", "second"),)


class Activity(Record):
    """Immutable transitions, including bulk cancellations and worker updates."""

    __tablename__ = "lead_activity"
    lead_id: Mapped[UUID] = col(ForeignKey("leads.id"), index=True)
    title: Mapped[str]
    detail: Mapped[str]
    due: Mapped[datetime | None]


class InventoryChange(Base):
    """Signed status counts. A null project marks the start of observation."""
    __tablename__ = "inventory_changes"
    id: Mapped[int] = col(primary_key=True)
    recorded_at: Mapped[datetime] = col(server_default=func.now(), index=True)
    project_id: Mapped[UUID | None] = col(index=True)
    status: Mapped[str | None]
    delta: Mapped[int]


class Notification(Record):
    """Per-user in-app alerts derived idempotently from CRM activity."""

    __tablename__ = "notifications"
    user_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    kind: Mapped[str]
    title: Mapped[str]
    detail: Mapped[str] = col(server_default="")
    link_kind: Mapped[str] = col(server_default="")
    link_id: Mapped[UUID | None]
    read_at: Mapped[datetime | None] = col(index=True)
    dedupe_key: Mapped[str] = col(unique=True)
    __table_args__ = (
        Index("ix_notifications_user_read_created", "user_id", "read_at", "created_at"),
    )


class Customer(Record):
    """Confirmed or prospective buyer record linked optionally to a lead."""

    __tablename__ = "customers"
    lead_id: Mapped[UUID | None] = col(ForeignKey("leads.id"), index=True)
    project_id: Mapped[UUID | None] = col(ForeignKey("projects.id"), index=True)
    owner_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    full_name: Mapped[str] = col(index=True)
    phone: Mapped[str] = col(server_default="", index=True)
    email: Mapped[str] = col(server_default="")
    address: Mapped[str] = col(server_default="")
    pan_last4: Mapped[str] = col(server_default="")
    notes: Mapped[str] = col(server_default="")
    archived: Mapped[bool] = col(server_default="false", index=True)


class FlatHold(Record):
    """Time-bound temporary reservation on a unit before formal booking."""

    __tablename__ = "flat_holds"
    unit_id: Mapped[UUID] = col(ForeignKey("units.id"), index=True)
    customer_id: Mapped[UUID] = col(ForeignKey("customers.id"), index=True)
    lead_id: Mapped[UUID | None] = col(ForeignKey("leads.id"), index=True)
    requested_by_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    released_by_id: Mapped[UUID | None] = col(ForeignKey("users.id"))
    status: Mapped[str] = col(server_default="active", index=True)
    expires_at: Mapped[datetime] = col(index=True)
    notes: Mapped[str] = col(server_default="")
    release_reason: Mapped[str] = col(server_default="")
    released_at: Mapped[datetime | None]
    __table_args__ = (
        CheckConstraint("status in ('active','released','expired','converted')"),
    )


class Booking(Record):
    """Formal unit booking with admin approval lifecycle."""

    __tablename__ = "bookings"
    unit_id: Mapped[UUID] = col(ForeignKey("units.id"), index=True)
    customer_id: Mapped[UUID] = col(ForeignKey("customers.id"), index=True)
    lead_id: Mapped[UUID | None] = col(ForeignKey("leads.id"), index=True)
    project_id: Mapped[UUID] = col(ForeignKey("projects.id"), index=True)
    requested_by_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    approved_by_id: Mapped[UUID | None] = col(ForeignKey("users.id"))
    status: Mapped[str] = col(server_default="pending_approval", index=True)
    agreed_price_inr: Mapped[int]
    token_amount_inr: Mapped[int] = col(server_default="0")
    payment_mode: Mapped[str] = col(server_default="bank_transfer")
    booking_date: Mapped[datetime] = col(server_default=func.now())
    notes: Mapped[str] = col(server_default="")
    decision_reason: Mapped[str] = col(server_default="")
    decided_at: Mapped[datetime | None]
    __table_args__ = (
        CheckConstraint("agreed_price_inr > 0 and token_amount_inr >= 0"),
        CheckConstraint("status in ('pending_approval','approved','rejected','cancelled')"),
    )


class LoanRecord(Record):
    """Customer home-loan tracking linked to a booking."""

    __tablename__ = "loan_records"
    booking_id: Mapped[UUID] = col(ForeignKey("bookings.id"), index=True)
    customer_id: Mapped[UUID] = col(ForeignKey("customers.id"), index=True)
    bank_name: Mapped[str]
    loan_amount_inr: Mapped[int]
    status: Mapped[str] = col(server_default="applied", index=True)
    application_ref: Mapped[str] = col(server_default="")
    sanctioned_at: Mapped[datetime | None]
    disbursed_at: Mapped[datetime | None]
    notes: Mapped[str] = col(server_default="")
    __table_args__ = (
        CheckConstraint("loan_amount_inr > 0"),
        CheckConstraint("status in ('applied','in_review','sanctioned','disbursed','rejected')"),
    )


class AttendanceRecord(Record):
    """Employee check-in/check-out with optional live camera selfie and GPS."""

    __tablename__ = "attendance_records"
    user_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    project_id: Mapped[UUID | None] = col(ForeignKey("projects.id"), index=True)
    reviewed_by_id: Mapped[UUID | None] = col(ForeignKey("users.id"))
    action: Mapped[str] = col(index=True)
    recorded_at: Mapped[datetime] = col(server_default=func.now(), index=True)
    latitude: Mapped[float | None]
    longitude: Mapped[float | None]
    accuracy_m: Mapped[float | None]
    photo_data: Mapped[bytes | None]
    photo_mime: Mapped[str] = col(server_default="")
    status: Mapped[str] = col(server_default="pending", index=True)
    notes: Mapped[str] = col(server_default="")
    review_note: Mapped[str] = col(server_default="")
    reviewed_at: Mapped[datetime | None]
    __table_args__ = (
        CheckConstraint("action in ('check_in','check_out')"),
        CheckConstraint("status in ('pending','approved','flagged','rejected')"),
    )


class SalaryStructure(Record):
    """Immutable effective-dated salary structure history per employee."""

    __tablename__ = "salary_structures"
    user_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    created_by_id: Mapped[UUID] = col(ForeignKey("users.id"))
    effective_from: Mapped[datetime] = col(index=True)
    monthly_base_inr: Mapped[int]
    allowances_inr: Mapped[int] = col(server_default="0")
    deductions_inr: Mapped[int] = col(server_default="0")
    notes: Mapped[str] = col(server_default="")
    __table_args__ = (
        CheckConstraint("monthly_base_inr > 0 and allowances_inr >= 0 and deductions_inr >= 0"),
    )


class PayrollRun(Record):
    """Monthly payroll calculation run (admin-only)."""

    __tablename__ = "payroll_runs"
    period_month: Mapped[str] = col(unique=True, index=True)
    working_days: Mapped[int] = col(server_default="26")
    status: Mapped[str] = col(server_default="draft", index=True)
    created_by_id: Mapped[UUID] = col(ForeignKey("users.id"))
    finalized_at: Mapped[datetime | None]
    __table_args__ = (
        CheckConstraint("working_days > 0 and working_days <= 31"),
        CheckConstraint("status in ('draft','finalized')"),
    )


class PayrollSlip(Record):
    """Individual employee payslip snapshot inside a PayrollRun."""

    __tablename__ = "payroll_slips"
    run_id: Mapped[UUID] = col(ForeignKey("payroll_runs.id"), index=True)
    user_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    structure_id: Mapped[UUID | None] = col(ForeignKey("salary_structures.id"))
    present_days: Mapped[int] = col(server_default="0")
    base_inr: Mapped[int]
    allowances_inr: Mapped[int]
    deductions_inr: Mapped[int]
    net_pay_inr: Mapped[int]
    __table_args__ = (
        UniqueConstraint("run_id", "user_id"),
        CheckConstraint("present_days >= 0 and net_pay_inr >= 0"),
    )


class BillDocument(Record):
    """Vendor bill/invoice repository with non-blocking OCR (Admin/Accounts only)."""

    __tablename__ = "bill_documents"
    project_id: Mapped[UUID | None] = col(ForeignKey("projects.id"), index=True)
    uploaded_by_id: Mapped[UUID] = col(ForeignKey("users.id"), index=True)
    vendor_name: Mapped[str] = col(index=True)
    category: Mapped[str] = col(server_default="other", index=True)
    invoice_number: Mapped[str] = col(server_default="")
    amount_inr: Mapped[int] = col(server_default="0")
    bill_date: Mapped[datetime | None] = col(index=True)
    filename: Mapped[str]
    mime_type: Mapped[str]
    checksum: Mapped[str] = col(unique=True)
    content: Mapped[bytes]
    ocr_status: Mapped[str] = col(server_default="pending")
    ocr_text: Mapped[str] = col(server_default="")
    notes: Mapped[str] = col(server_default="")
    status: Mapped[str] = col(server_default="recorded", index=True)
    __table_args__ = (
        CheckConstraint("amount_inr >= 0"),
        CheckConstraint("category in ('material','labour','utility','marketing','legal','other')"),
        CheckConstraint("ocr_status in ('pending','completed','skipped','failed')"),
        CheckConstraint("status in ('recorded','verified','archived')"),
    )

