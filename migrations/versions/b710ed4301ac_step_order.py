"""Track step order independently of retry time."""

from alembic import op
import sqlalchemy as sa

revision = "b710ed4301ac"
down_revision = "515e9b129cd2"


def upgrade():
    op.add_column(
        "followup_tasks", sa.Column("step_index", sa.Integer(), nullable=False, server_default="0")
    )
    op.execute("""UPDATE followup_tasks SET step_index=substring(dedupe from '-([0-9]+)$')::integer
        WHERE sequence_id IS NOT NULL AND dedupe ~ '-[0-9]+$'""")
    op.create_index(
        "ix_task_sequence_order",
        "followup_tasks",
        ["lead_id", "sequence_id", "step_index", "status"],
    )


def downgrade():
    op.drop_index("ix_task_sequence_order", table_name="followup_tasks")
    op.drop_column("followup_tasks", "step_index")
