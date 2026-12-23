"""attendance_records table for live camera + GPS attendance tracking.

Revision ID: f02700000001
Revises: f02600000001
Create Date: 2026-12-23
"""

import sqlalchemy as sa
from alembic import op

revision = "f02700000001"
down_revision = "f02600000001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "attendance_records",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id"), nullable=True),
        sa.Column("reviewed_by_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("action", sa.String(), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("accuracy_m", sa.Float(), nullable=True),
        sa.Column("photo_data", sa.LargeBinary(), nullable=True),
        sa.Column("photo_mime", sa.String(), server_default="", nullable=False),
        sa.Column("status", sa.String(), server_default="pending", nullable=False),
        sa.Column("notes", sa.String(), server_default="", nullable=False),
        sa.Column("review_note", sa.String(), server_default="", nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("action in ('check_in','check_out')"),
        sa.CheckConstraint("status in ('pending','approved','flagged','rejected')"),
    )
    op.create_index("ix_attendance_records_user_id", "attendance_records", ["user_id"])
    op.create_index("ix_attendance_records_project_id", "attendance_records", ["project_id"])
    op.create_index("ix_attendance_records_action", "attendance_records", ["action"])
    op.create_index("ix_attendance_records_recorded_at", "attendance_records", ["recorded_at"])
    op.create_index("ix_attendance_records_status", "attendance_records", ["status"])


def downgrade() -> None:
    op.drop_table("attendance_records")
