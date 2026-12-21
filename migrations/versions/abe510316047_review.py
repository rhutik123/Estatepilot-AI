"""Account status, archive and lead evidence."""

import sqlalchemy as sa
from alembic import op

revision = "abe510316047"
down_revision = "0231d4f7dbad"


def upgrade():
    op.add_column("users", sa.Column("active", sa.Boolean(), server_default="true", nullable=False))
    op.add_column(
        "leads", sa.Column("archived", sa.Boolean(), server_default="false", nullable=False)
    )
    op.create_index("ix_leads_archived", "leads", ["archived"])
    for table in ("lead_assignments", "qualification_reviews"):
        history = table == "lead_assignments"
        extra = (
            [sa.Column("owner_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=False)]
            if history
            else [
                sa.Column("decision", sa.String(), nullable=False),
                sa.Column("snapshot", sa.JSON(), nullable=False),
            ]
        )
        op.create_table(
            table,
            sa.Column("id", sa.UUID(), primary_key=True),
            sa.Column("lead_id", sa.UUID(), sa.ForeignKey("leads.id"), nullable=False),
            sa.Column("actor_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=history),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
            *extra,
        )
        op.create_index("ix_" + table + "_lead_id", table, ["lead_id"])
    op.execute(
        "INSERT INTO lead_assignments (id,lead_id,owner_id) SELECT gen_random_uuid(),id,owner_id FROM leads"
    )


def downgrade():
    op.drop_table("qualification_reviews")
    op.drop_table("lead_assignments")
    op.drop_column("leads", "archived")
    op.drop_column("users", "active")
