"""Admin review of duplicate candidates."""

import sqlalchemy as sa
from alembic import op

revision = "aeefc821ffc0"
down_revision = "abe510316047"


def upgrade():
    op.create_table(
        "distinct_leads",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column("first", sa.UUID(), sa.ForeignKey("leads.id"), nullable=False),
        sa.Column("second", sa.UUID(), sa.ForeignKey("leads.id"), nullable=False),
        sa.Column("actor_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.UniqueConstraint("first", "second"),
    )


def downgrade():
    op.drop_table("distinct_leads")
