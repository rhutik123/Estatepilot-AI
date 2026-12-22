"""Scale indexes for leads, tasks, audit logs and notifications."""

from alembic import op

revision = "e02200000001"
down_revision = "d02000000001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "ix_leads_active_stage_created",
        "leads",
        ["archived", "stage", "created_at"],
    )
    op.create_index(
        "ix_tasks_status_due",
        "followup_tasks",
        ["status", "due"],
    )
    op.create_index(
        "ix_audit_entity_action_created",
        "audit_logs",
        ["entity", "action", "created_at"],
    )
    op.create_index(
        "ix_notifications_user_read_created",
        "notifications",
        ["user_id", "read_at", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_notifications_user_read_created", table_name="notifications")
    op.drop_index("ix_audit_entity_action_created", table_name="audit_logs")
    op.drop_index("ix_tasks_status_due", table_name="followup_tasks")
    op.drop_index("ix_leads_active_stage_created", table_name="leads")
