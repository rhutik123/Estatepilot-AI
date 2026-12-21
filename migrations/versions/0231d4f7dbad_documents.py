"""Durable PDF queue."""

from alembic import op
import sqlalchemy as sa

revision = "0231d4f7dbad"
down_revision = "b710ed4301ac"


def upgrade():
    op.add_column(
        "documents", sa.Column("status", sa.String(), nullable=False, server_default="ready")
    )
    op.add_column("documents", sa.Column("error", sa.String(), nullable=False, server_default=""))
    op.create_index("ix_documents_status", "documents", ["status"])


def downgrade():
    op.drop_index("ix_documents_status", table_name="documents")
    op.drop_column("documents", "error")
    op.drop_column("documents", "status")
