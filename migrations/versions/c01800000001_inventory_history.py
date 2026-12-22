"""Begin recording inventory history without reconstructing unobserved dates."""

import sqlalchemy as sa
from alembic import op

revision = "c01800000001"
down_revision = "bfc160000001"


def upgrade():
    op.create_table(
        "inventory_changes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "recorded_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
            index=True,
        ),
        sa.Column("project_id", sa.UUID(), index=True),
        sa.Column("status", sa.String()),
        sa.Column("delta", sa.Integer(), nullable=False),
    )
    op.execute("LOCK TABLE units IN SHARE ROW EXCLUSIVE MODE")
    op.execute("INSERT INTO inventory_changes(delta) VALUES (0)")
    op.execute("""
        INSERT INTO inventory_changes(project_id, status, delta)
        SELECT project_id, status, count(*) FROM units GROUP BY project_id, status
    """)
    op.execute("""
        CREATE FUNCTION ep_record_inventory() RETURNS trigger LANGUAGE plpgsql AS $$
        DECLARE observed timestamptz := clock_timestamp();
        BEGIN
          IF TG_OP='UPDATE' AND (NEW.project_id,NEW.status)=(OLD.project_id,OLD.status) THEN
            RETURN NULL;
          END IF;
          IF TG_OP <> 'INSERT' THEN
            INSERT INTO inventory_changes(recorded_at,project_id,status,delta)
            VALUES(observed,OLD.project_id,OLD.status,-1);
          END IF;
          IF TG_OP <> 'DELETE' THEN
            INSERT INTO inventory_changes(recorded_at,project_id,status,delta)
            VALUES(observed,NEW.project_id,NEW.status,1);
          END IF;
          RETURN NULL;
        END $$;
    """)
    op.execute("""
        CREATE TRIGGER ep_record_inventory AFTER INSERT OR DELETE OR UPDATE OF project_id,status
        ON units FOR EACH ROW EXECUTE FUNCTION ep_record_inventory()
    """)


def downgrade():
    op.execute("DROP TRIGGER ep_record_inventory ON units")
    op.execute("DROP FUNCTION ep_record_inventory()")
    op.drop_table("inventory_changes")
