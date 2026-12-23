"""customers, flat_holds, bookings, and loan_records tables.

Revision ID: f02600000001
Revises: f02500000001
Create Date: 2026-12-23
"""

import sqlalchemy as sa
from alembic import op

revision = "f02600000001"
down_revision = "f02500000001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "customers",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("lead_id", sa.Uuid(), sa.ForeignKey("leads.id"), nullable=True),
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id"), nullable=True),
        sa.Column("owner_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("full_name", sa.String(), nullable=False),
        sa.Column("phone", sa.String(), server_default="", nullable=False),
        sa.Column("email", sa.String(), server_default="", nullable=False),
        sa.Column("address", sa.String(), server_default="", nullable=False),
        sa.Column("pan_last4", sa.String(), server_default="", nullable=False),
        sa.Column("notes", sa.String(), server_default="", nullable=False),
        sa.Column("archived", sa.Boolean(), server_default="false", nullable=False),
    )
    op.create_index("ix_customers_lead_id", "customers", ["lead_id"])
    op.create_index("ix_customers_project_id", "customers", ["project_id"])
    op.create_index("ix_customers_owner_id", "customers", ["owner_id"])
    op.create_index("ix_customers_full_name", "customers", ["full_name"])
    op.create_index("ix_customers_phone", "customers", ["phone"])
    op.create_index("ix_customers_archived", "customers", ["archived"])

    op.create_table(
        "flat_holds",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("unit_id", sa.Uuid(), sa.ForeignKey("units.id"), nullable=False),
        sa.Column("customer_id", sa.Uuid(), sa.ForeignKey("customers.id"), nullable=False),
        sa.Column("lead_id", sa.Uuid(), sa.ForeignKey("leads.id"), nullable=True),
        sa.Column("requested_by_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("released_by_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("status", sa.String(), server_default="active", nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("notes", sa.String(), server_default="", nullable=False),
        sa.Column("release_reason", sa.String(), server_default="", nullable=False),
        sa.Column("released_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("status in ('active','released','expired','converted')"),
    )
    op.create_index("ix_flat_holds_unit_id", "flat_holds", ["unit_id"])
    op.create_index("ix_flat_holds_customer_id", "flat_holds", ["customer_id"])
    op.create_index("ix_flat_holds_lead_id", "flat_holds", ["lead_id"])
    op.create_index("ix_flat_holds_requested_by_id", "flat_holds", ["requested_by_id"])
    op.create_index("ix_flat_holds_status", "flat_holds", ["status"])
    op.create_index("ix_flat_holds_expires_at", "flat_holds", ["expires_at"])

    op.create_table(
        "bookings",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("unit_id", sa.Uuid(), sa.ForeignKey("units.id"), nullable=False),
        sa.Column("customer_id", sa.Uuid(), sa.ForeignKey("customers.id"), nullable=False),
        sa.Column("lead_id", sa.Uuid(), sa.ForeignKey("leads.id"), nullable=True),
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id"), nullable=False),
        sa.Column("requested_by_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("approved_by_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("status", sa.String(), server_default="pending_approval", nullable=False),
        sa.Column("agreed_price_inr", sa.Integer(), nullable=False),
        sa.Column("token_amount_inr", sa.Integer(), server_default="0", nullable=False),
        sa.Column("payment_mode", sa.String(), server_default="bank_transfer", nullable=False),
        sa.Column("booking_date", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("notes", sa.String(), server_default="", nullable=False),
        sa.Column("decision_reason", sa.String(), server_default="", nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("agreed_price_inr > 0 and token_amount_inr >= 0"),
        sa.CheckConstraint("status in ('pending_approval','approved','rejected','cancelled')"),
    )
    op.create_index("ix_bookings_unit_id", "bookings", ["unit_id"])
    op.create_index("ix_bookings_customer_id", "bookings", ["customer_id"])
    op.create_index("ix_bookings_lead_id", "bookings", ["lead_id"])
    op.create_index("ix_bookings_project_id", "bookings", ["project_id"])
    op.create_index("ix_bookings_requested_by_id", "bookings", ["requested_by_id"])
    op.create_index("ix_bookings_status", "bookings", ["status"])

    op.create_table(
        "loan_records",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("booking_id", sa.Uuid(), sa.ForeignKey("bookings.id"), nullable=False),
        sa.Column("customer_id", sa.Uuid(), sa.ForeignKey("customers.id"), nullable=False),
        sa.Column("bank_name", sa.String(), nullable=False),
        sa.Column("loan_amount_inr", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(), server_default="applied", nullable=False),
        sa.Column("application_ref", sa.String(), server_default="", nullable=False),
        sa.Column("sanctioned_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("disbursed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.String(), server_default="", nullable=False),
        sa.CheckConstraint("loan_amount_inr > 0"),
        sa.CheckConstraint("status in ('applied','in_review','sanctioned','disbursed','rejected')"),
    )
    op.create_index("ix_loan_records_booking_id", "loan_records", ["booking_id"])
    op.create_index("ix_loan_records_customer_id", "loan_records", ["customer_id"])
    op.create_index("ix_loan_records_status", "loan_records", ["status"])


def downgrade() -> None:
    op.drop_table("loan_records")
    op.drop_table("bookings")
    op.drop_table("flat_holds")
    op.drop_table("customers")
