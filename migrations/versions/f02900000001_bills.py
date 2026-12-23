"""bill_documents table for Admin/Accounts vendor bill repository.

Revision ID: f02900000001
Revises: f02800000001
Create Date: 2026-12-23
"""

import sqlalchemy as sa
from alembic import op

revision = "f02900000001"
down_revision = "f02800000001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "bill_documents",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id"), nullable=True),
        sa.Column("uploaded_by_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("vendor_name", sa.String(), nullable=False),
        sa.Column("category", sa.String(), server_default="other", nullable=False),
        sa.Column("invoice_number", sa.String(), server_default="", nullable=False),
        sa.Column("amount_inr", sa.Integer(), server_default="0", nullable=False),
        sa.Column("bill_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column("filename", sa.String(), nullable=False),
        sa.Column("mime_type", sa.String(), nullable=False),
        sa.Column("checksum", sa.String(), nullable=False),
        sa.Column("content", sa.LargeBinary(), nullable=False),
        sa.Column("ocr_status", sa.String(), server_default="pending", nullable=False),
        sa.Column("ocr_text", sa.String(), server_default="", nullable=False),
        sa.Column("notes", sa.String(), server_default="", nullable=False),
        sa.Column("status", sa.String(), server_default="recorded", nullable=False),
        sa.CheckConstraint("amount_inr >= 0"),
        sa.CheckConstraint("category in ('material','labour','utility','marketing','legal','other')"),
        sa.CheckConstraint("ocr_status in ('pending','completed','skipped','failed')"),
        sa.CheckConstraint("status in ('recorded','verified','archived')"),
        sa.UniqueConstraint("checksum"),
    )
    op.create_index("ix_bill_documents_project_id", "bill_documents", ["project_id"])
    op.create_index("ix_bill_documents_uploaded_by_id", "bill_documents", ["uploaded_by_id"])
    op.create_index("ix_bill_documents_vendor_name", "bill_documents", ["vendor_name"])
    op.create_index("ix_bill_documents_category", "bill_documents", ["category"])
    op.create_index("ix_bill_documents_bill_date", "bill_documents", ["bill_date"])
    op.create_index("ix_bill_documents_status", "bill_documents", ["status"])


def downgrade() -> None:
    op.drop_table("bill_documents")
