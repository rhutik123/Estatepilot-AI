"""Daily work, visits and durable lead history."""

import sqlalchemy as sa
from alembic import op

revision = "bfc160000001"
down_revision = "aeefc821ffc0"


def upgrade():
    op.add_column(
        "followup_tasks", sa.Column("visit_project_id", sa.UUID(), sa.ForeignKey("projects.id"))
    )
    op.add_column(
        "followup_tasks", sa.Column("resolution", sa.String(), nullable=False, server_default="")
    )
    op.create_table(
        "lead_activity",
        sa.Column("id", sa.UUID(), primary_key=True),
        sa.Column("lead_id", sa.UUID(), sa.ForeignKey("leads.id"), nullable=False, index=True),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("detail", sa.String(), nullable=False),
        sa.Column("due", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
    )
    # The old assistant copied its call date onto the lead. Keep the actual call only.
    op.execute("""
        UPDATE leads l SET next_followup = NULL WHERE next_followup IS NOT NULL AND
        (archived OR paused OR opted_out OR stage IN ('won','lost') OR EXISTS (
            SELECT 1 FROM followup_tasks t JOIN agent_runs a ON a.id::text=t.dedupe
            WHERE t.lead_id=l.id AND t.due=l.next_followup AND a.tool='create_followup'))
    """)
    op.execute("""
        INSERT INTO followup_tasks(id,lead_id,due,channel,body,status,attempts,dedupe)
        SELECT gen_random_uuid(),id,next_followup,'reminder','Manual follow-up','pending',0,
               gen_random_uuid()::text FROM leads WHERE next_followup IS NOT NULL
    """)
    op.execute("""
        INSERT INTO lead_activity(id,lead_id,title,detail,due,created_at)
        SELECT gen_random_uuid(), lead_id, channel || ' · ' || status, body, due, updated_at
        FROM followup_tasks
    """)
    # Capture bulk SQL updates too, including cancellations from plan changes.
    op.execute("""
        CREATE FUNCTION ep_task_history() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF TG_OP='UPDATE' AND (OLD.status,OLD.due,OLD.resolution)
              IS NOT DISTINCT FROM (NEW.status,NEW.due,NEW.resolution) THEN RETURN NEW; END IF;
          INSERT INTO lead_activity(id,lead_id,title,detail,due,created_at)
          VALUES(gen_random_uuid(), NEW.lead_id, NEW.channel || ' · ' ||
              CASE WHEN TG_OP='UPDATE' AND OLD.due<>NEW.due THEN 'rescheduled'
                   ELSE NEW.status END,
              concat_ws(' · ', (SELECT name FROM projects WHERE id=NEW.visit_project_id),
                        NEW.body, nullif(NEW.resolution,'')), NEW.due, clock_timestamp());
          RETURN NEW;
        END $$;
    """)
    op.execute("""
        CREATE TRIGGER ep_task_history AFTER INSERT OR UPDATE ON followup_tasks
        FOR EACH ROW EXECUTE FUNCTION ep_task_history()
    """)
    # Existing lead forms, imports, seed and call logging all write this optional reminder.
    op.execute("""
        CREATE FUNCTION ep_lead_history() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF TG_OP='UPDATE' THEN
            IF NEW.stage<>OLD.stage THEN
              INSERT INTO lead_activity(id,lead_id,title,detail,created_at)
              VALUES(gen_random_uuid(),NEW.id,'Stage changed',OLD.stage || ' → ' || NEW.stage,clock_timestamp());
            END IF;
            IF NEW.notes<>OLD.notes THEN
              INSERT INTO lead_activity(id,lead_id,title,detail,created_at)
              VALUES(gen_random_uuid(),NEW.id,'Notes updated',NEW.notes,clock_timestamp());
            END IF;
            IF (NEW.paused,NEW.opted_out,NEW.archived,NEW.consent_at) IS DISTINCT FROM
               (OLD.paused,OLD.opted_out,OLD.archived,OLD.consent_at) THEN
              INSERT INTO lead_activity(id,lead_id,title,detail,created_at)
              VALUES(gen_random_uuid(),NEW.id,'Contact status',
              CASE WHEN NEW.archived THEN 'Archived' WHEN NEW.opted_out THEN 'Opted out'
                   WHEN NEW.paused THEN 'Paused' WHEN NEW.consent_at IS NOT NULL THEN 'Active with consent'
                   ELSE 'Active without consent' END,clock_timestamp());
            END IF;
            IF NEW.next_followup IS NOT DISTINCT FROM OLD.next_followup THEN RETURN NEW; END IF;
          ELSIF NEW.notes<>'' THEN
            INSERT INTO lead_activity(id,lead_id,title,detail) VALUES(gen_random_uuid(),NEW.id,'Notes',NEW.notes);
          END IF;
          IF NEW.next_followup IS NULL THEN
            UPDATE followup_tasks SET status='cancelled',updated_at=clock_timestamp()
              WHERE lead_id=NEW.id AND channel='reminder' AND status='pending';
          ELSIF NOT (NEW.paused OR NEW.archived OR NEW.opted_out OR NEW.stage IN ('won','lost')) THEN
            UPDATE followup_tasks SET due=NEW.next_followup,updated_at=clock_timestamp()
              WHERE lead_id=NEW.id AND channel='reminder' AND status='pending';
            IF NOT FOUND THEN
              INSERT INTO followup_tasks(id,lead_id,due,channel,body,status,attempts,dedupe)
              VALUES(gen_random_uuid(),NEW.id,NEW.next_followup,'reminder','Manual follow-up',
                     'pending',0,gen_random_uuid()::text);
            END IF;
          END IF;
          RETURN NEW;
        END $$;
    """)
    op.execute("""
        CREATE TRIGGER ep_lead_history AFTER INSERT OR UPDATE ON leads
        FOR EACH ROW EXECUTE FUNCTION ep_lead_history()
    """)


def downgrade():
    op.execute("DROP TRIGGER ep_lead_history ON leads")
    op.execute("DROP TRIGGER ep_task_history ON followup_tasks")
    op.execute("DROP FUNCTION ep_lead_history()")
    op.execute("DROP FUNCTION ep_task_history()")
    op.execute("DELETE FROM followup_tasks WHERE channel IN ('reminder','visit')")
    op.drop_table("lead_activity")
    op.drop_column("followup_tasks", "resolution")
    op.drop_column("followup_tasks", "visit_project_id")
