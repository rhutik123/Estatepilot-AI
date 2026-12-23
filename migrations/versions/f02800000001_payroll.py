"""salary_structures, payroll_runs, and payroll_slips tables.

Revision ID: f02800000001
Revises: f02700000001
Create Date: 2026-12-23
"""

import sqlalchemy as sa
from alembic import op

revision = "f02800000001"
down_revision = "f02700000001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "salary_structures",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_by_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("effective_from", sa.DateTime(timezone=True), nullable=False),
        sa.Column("monthly_base_inr", sa.Integer(), nullable=False),
        sa.Column("allowances_inr", sa.Integer(), server_default="0", nullable=False),
        sa.Column("deductions_inr", sa.Integer(), server_default="0", nullable=False),
        sa.Column("notes", sa.String(), server_default="", nullable=False),
        sa.CheckConstraint("monthly_base_inr > 0 and allowances_inr >= 0 and deductions_inr >= 0"),
    )
    op.create_index("ix_salary_structures_user_id", "salary_structures", ["user_id"])
    op.create_index("ix_salary_structures_effective_from", "salary_structures", ["effective_from"])

    op.create_table(
        "payroll_runs",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("period_month", sa.String(), nullable=False),
        sa.Column("working_days", sa.Integer(), server_default="26", nullable=False),
        sa.Column("status", sa.String(), server_default="draft", nullable=False),
        sa.Column("created_by_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("finalized_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("working_days > 0 and working_days <= 31"),
        sa.CheckConstraint("status in ('draft','finalized')"),
    )
    op.create_index("ix_payroll_runs_period_month", "payroll_runs", ["period_month"], unique=True)
    op.create_index("ix_payroll_runs_status", "payroll_runs", ["status"])

    op.create_table(
        "payroll_slips",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("run_id", sa.Uuid(), sa.ForeignKey("payroll_runs.id"), nullable=False),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("structure_id", sa.Uuid(), sa.ForeignKey("salary_structures.id"), nullable=True),
        sa.Column("present_days", sa.Integer(), server_default="0", nullable=False),
        sa.Column("base_inr", sa.Integer(), nullable=False),
        sa.Column("allowances_inr", sa.Integer(), nullable=False),
        sa.Column("deductions_inr", sa.Integer(), nullable=False),
        sa.Column("net_pay_inr", sa.Integer(), nullable=False),
        sa.UniqueConstraint("run_id", "user_id"),
        sa.CheckConstraint("present_days >= 0 and net_pay_inr >= 0"),
    )
    op.create_index("ix_payroll_slips_run_id", "payroll_slips", ["run_id"])
    op.create_index("ix_payroll_slips_user_id", "payroll_slips", ["user_id"])


def downgrade() -> None:
    op.drop_table("payroll_slips")
    op.drop_table("payroll_runs")
    op.drop_table("salary_structures")
