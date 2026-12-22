"""Aggregate-only sales reports. All customer queries start from CRM visibility."""

import csv
from collections import Counter, defaultdict
from datetime import UTC, date, datetime, time, timedelta
from io import BytesIO, StringIO
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Response
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import ARRAY, DateTime, Integer, distinct, func, literal, select, union_all

from estatepilot.auth import DB, Actor, Admin
from estatepilot.crm import scope
from estatepilot.models import Interaction, InventoryChange, Lead, Message, Project, Task, User
from estatepilot.sheets import safe

router = APIRouter(prefix="/api/v1/reports")
STAGES = (
    "new",
    "contacted",
    "qualified",
    "site_visit_scheduled",
    "negotiation",
    "won",
    "lost",
    "nurture",
)
STOCK = ("available", "on_hold", "booked", "sold", "unlisted")


class Selection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    start: date
    through: date
    zone: str = Field(default="Asia/Kolkata", max_length=80)
    project: UUID | None = None
    owner: UUID | None = None
    stage: str | None = None

    def bounds(self):
        try:
            zone = ZoneInfo(self.zone)
        except (ZoneInfoNotFoundError, ValueError):
            raise HTTPException(422, "Choose a valid time zone") from None
        today = datetime.now(zone).date()
        if (
            not 0 <= (self.through - self.start).days < 366
            or self.through > today
            or self.start.year < 1900
        ):
            raise HTTPException(422, "Choose up to 366 days through today")
        if self.stage and self.stage not in STAGES:
            raise HTTPException(422, "Unknown lead stage")
        return (
            datetime.combine(self.start, time.min, zone),
            datetime.combine(self.through + timedelta(days=1), time.min, zone),
        )


def rate(part, base):
    return round(100 * part / base, 1) if base else None


def stock_history(db, filters, start, end, days, local_day):
    change = InventoryChange
    first = db.scalar(select(func.min(change.recorded_at)).where(change.project_id.is_(None)))
    since = first.astimezone(start.tzinfo).date()
    day = local_day(change.recorded_at)
    bucket = func.greatest(day, filters.start)
    query = select(bucket, change.status, func.sum(change.delta)).where(
        change.project_id.is_not(None), change.recorded_at < end
    )
    if filters.project:
        query = query.where(change.project_id == filters.project)
    changes = defaultdict(Counter)
    for key, status, n in db.execute(query.group_by(bucket, change.status)):
        changes[key][status] += n
    counts = Counter()
    for key, values in days.items():
        counts.update(changes[key])
        values["available"] = counts["available"] if key >= since else None
    return {
        "since": since,
        "counts": {s: counts[s] for s in STOCK} if filters.through >= since else None,
    }


def segment(db, cohort, label, model=None, join_key=None):
    won = func.count().filter(cohort.c.stage == "won")
    query = select(label, func.count(), won).select_from(cohort)
    if model is not None:
        query = query.outerjoin(model, model.id == join_key)
    return [
        {"label": name or "Unassigned", "leads": n, "won": w, "conversion": rate(w, n)}
        for name, n, w in db.execute(query.group_by(label).order_by(func.count().desc(), label))
    ]


def report(db, actor, filters):
    start, end = filters.bounds()
    if actor.role != "admin" and filters.owner and filters.owner != actor.id:
        raise HTTPException(403, "Only your assigned leads are available")
    allowed = scope(actor).with_only_columns(
        Lead.id, Lead.owner_id, Lead.stage, Lead.source, Lead.project_id, Lead.created_at
    )
    if filters.owner:
        allowed = allowed.where(Lead.owner_id == filters.owner)
    if filters.stage:
        allowed = allowed.where(Lead.stage == filters.stage)
    task_scope = allowed.subquery()
    if filters.project:
        allowed = allowed.where(Lead.project_id == filters.project)
    leads = allowed.subquery()
    cohort = allowed.where(Lead.created_at >= start, Lead.created_at < end).subquery()
    c = cohort.c
    stages = Counter(dict(db.execute(select(c.stage, func.count()).group_by(c.stage)).all()))
    total = sum(stages.values())
    days = {
        filters.start + timedelta(days=i): Counter()
        for i in range((filters.through - filters.start).days + 1)
    }

    # Resolve browser zone aliases once. Local days need not be 24 hours long.
    midnights = literal(
        [datetime.combine(d, time.min, start.tzinfo).astimezone(UTC) for d in days],
        type_=ARRAY(DateTime(timezone=True)),
    )

    def local_day(column):
        # width_bucket is one-based and returns zero for pre-period inventory.
        return literal(filters.start) + (func.width_bucket(column, midnights, type_=Integer) - 1)

    created = local_day(c.created_at)
    for day, n, won in db.execute(
        select(created, func.count(), func.count().filter(c.stage == "won")).group_by(created)
    ):
        days[day].update(leads=n, won=won)

    # Calls and messages count events on any visible lead, including older leads.
    calls = (
        select(Interaction.created_at, Interaction.lead_id, Interaction.outcome)
        .join(leads, Interaction.lead_id == leads.c.id)
        .subquery()
    )
    day = local_day(calls.c.created_at)
    outcomes = Counter()
    for key, outcome, n in db.execute(
        select(day, calls.c.outcome, func.count())
        .where(calls.c.created_at >= start, calls.c.created_at < end)
        .group_by(day, calls.c.outcome)
    ):
        days[key]["calls"] += n
        outcomes[outcome] += n

    messages = (
        select(Message.lead_id, Message.created_at, Message.direction)
        .join(leads, Message.lead_id == leads.c.id)
        .where(Message.status.in_(["simulated_received", "simulated_delivered"]))
        .subquery()
    )
    m = messages.c
    day = local_day(m.created_at)
    for key, direction, n in db.execute(
        select(day, m.direction, func.count())
        .where(m.created_at >= start, m.created_at < end)
        .group_by(day, m.direction)
    ):
        days[key]["sent" if direction == "outbound" else "received"] += n

    sent = (
        select(m.lead_id, func.min(m.created_at).label("first"))
        .where(m.direction == "outbound", m.created_at >= start, m.created_at < end)
        .group_by(m.lead_id)
        .subquery()
    )
    recipients, replies = db.execute(
        select(func.count(distinct(sent.c.lead_id)), func.count(distinct(m.lead_id)))
        .select_from(sent)
        .outerjoin(
            messages,
            (m.lead_id == sent.c.lead_id)
            & (m.direction == "inbound")
            & (m.created_at > sent.c.first)
            & (m.created_at < end),
        )
    ).one()

    attempts = union_all(
        select(calls.c.lead_id, calls.c.created_at),
        select(m.lead_id, m.created_at).where(m.direction == "outbound"),
    ).subquery()
    first = (
        select(
            c.id,
            func.min(func.extract("epoch", attempts.c.created_at - c.created_at)).label("seconds"),
            func.min(attempts.c.created_at).label("at"),
        )
        .join(attempts, attempts.c.lead_id == c.id)
        .where(attempts.c.created_at >= c.created_at, attempts.c.created_at < end)
        .group_by(c.id)
        .subquery()
    )
    contacted, seconds = db.execute(select(func.count(first.c.id), func.avg(first.c.seconds))).one()

    # One task contributes once on its scheduled day. A visit can target a different project.
    tasks = (
        select(Task.due, Task.channel, Task.status, Task.lead_id, task_scope.c.stage)
        .join(task_scope, Task.lead_id == task_scope.c.id)
        .where(Task.due >= start, Task.due < end)
    )
    if filters.project:
        tasks = tasks.where(
            func.coalesce(Task.visit_project_id, task_scope.c.project_id) == filters.project
        )
    tasks = tasks.subquery()
    t = tasks.c
    day = local_day(t.due)
    for key, channel, status, n in db.execute(
        select(day, t.channel, t.status, func.count()).group_by(day, t.channel, t.status)
    ):
        row = days[key]
        if status == "cancelled":
            row["cancelled"] += n
        elif channel == "visit":
            row["visits"] += n
            if status == "done":
                row["attended"] += n
            elif status == "no_show":
                row["missed"] += n
        else:
            row["followups"] += n
            if status in ("done", "simulated"):
                row["completed"] += n
            elif status == "failed":
                row["failed"] += n
    visitors, converted = db.execute(
        select(
            func.count(distinct(t.lead_id)),
            func.count(distinct(t.lead_id)).filter(t.stage == "won"),
        ).where(t.channel == "visit", t.status == "done")
    ).one()

    # Nested sets, with no assumption that a lead passed through skipped stages.
    visited = (
        select(distinct(c.id).label("id"))
        .select_from(cohort)
        .join(first, first.c.id == c.id)
        .join(tasks, t.lead_id == c.id)
        .where(t.channel == "visit", t.status == "done", t.due >= first.c.at)
        .subquery()
    )
    tours, closed = db.execute(
        select(func.count(), func.count().filter(c.stage == "won"))
        .select_from(cohort)
        .join(visited, visited.c.id == c.id)
    ).one()
    inventory = stock_history(db, filters, start, end, days, local_day)
    for values in days.values():
        for key in COLUMNS:
            values.setdefault(key, 0)
    monthly = defaultdict(Counter)
    totals = Counter()
    daily = []
    for key, row in days.items():
        month = key.strftime("%Y-%m")
        available = row.pop("available")
        totals.update(row)
        monthly[month].update(row)
        monthly[month]["available"] = available
        daily.append({"date": key, **row, "available": available})

    def period(key, row):
        return {
            "month": key,
            **row,
            "conversion": rate(row["won"], row["leads"]),
            "completion": rate(row["completed"], row["followups"]),
        }

    owner_name = (
        db.scalar(select(User.username).where(User.id == filters.owner)) if filters.owner else None
    )
    project_name = (
        db.scalar(select(Project.name).where(Project.id == filters.project))
        if filters.project
        else None
    )
    return {
        "demo": True,
        "start": filters.start,
        "through": filters.through,
        "zone": filters.zone,
        "owner": (owner_name or ("Unknown" if filters.owner else "All"))
        if actor.role == "admin"
        else actor.username,
        "project": project_name or ("Unknown" if filters.project else "All"),
        "stage": filters.stage or "All",
        "generated": datetime.now(UTC).isoformat(),
        "totals": {
            **totals,
            "leads": total,
            "won": stages["won"],
            "conversion": rate(stages["won"], total),
            "completion": rate(totals["completed"], totals["followups"]),
            "visitors": visitors,
            "visit_wins": converted,
            "visit_conversion": rate(converted, visitors),
            "contacted": contacted,
            "response_minutes": round(float(seconds) / 60, 1) if seconds is not None else None,
            "recipients": recipients,
            "replies": replies,
            "reply_rate": rate(replies, recipients),
        },
        "funnel": {
            "Leads created": total,
            "First outreach": contacted,
            "Visit after outreach": tours,
            "Now won": closed,
        },
        "daily": daily,
        "monthly": [period(k, v) for k, v in monthly.items()],
        "stages": {s: stages[s] for s in STAGES},
        "outcomes": dict(outcomes),
        "sources": segment(db, cohort, c.source),
        "projects": segment(db, cohort, Project.name, Project, c.project_id),
        "owners": segment(db, cohort, User.username, User, c.owner_id),
        "inventory": inventory,
    }


@router.post("/sales")
def sales(data: Selection, db: DB, actor: Actor):
    return report(db, actor, data)


COLUMNS = {
    "leads": "Leads added",
    "won": "Now won",
    "calls": "Calls",
    "visits": "Visits scheduled",
    "attended": "Visits completed",
    "missed": "No-shows",
    "followups": "Follow-ups due",
    "completed": "Completed",
    "failed": "Failed",
    "cancelled": "Tasks cancelled",
    "sent": "Simulator sent",
    "received": "Simulator received",
    "available": "Available units",
}
EXTRA = {
    "conversion": "Lead conversion (%)",
    "completion": "Follow-up completion (%)",
    "visitors": "Distinct visitors",
    "visit_wins": "Visitors now won",
    "visit_conversion": "Visit conversion (%)",
    "contacted": "Leads with outreach",
    "response_minutes": "Mean first outreach (minutes)",
    "recipients": "Simulator recipients",
    "replies": "Recipients who replied",
    "reply_rate": "Simulator reply rate (%)",
}


def sections(data):
    yield (
        "Summary",
        [
            ["Demo sales report", "Value"],
            *[
                [k.title(), str(data[k])]
                for k in ("start", "through", "zone", "project", "owner", "stage", "generated")
            ],
            *[
                [label, data["totals"].get(key, 0)]
                for key, label in (COLUMNS | EXTRA).items()
                if key != "available"
            ],
            ["Inventory history begins", str(data["inventory"]["since"])],
            [
                "Lead basis",
                "Created in range, current stage and assignment. Archived leads excluded.",
            ],
            [
                "Activity basis",
                "Calls and simulator messages by log date. Tasks by due date, current status.",
            ],
            ["Funnel", "Each step requires the preceding step. Visits must follow outreach."],
            [
                "First outreach",
                "Mean time to first logged call or simulated send before range end.",
            ],
            ["Visits", "Current won share of distinct leads with a completed visit due in range."],
            ["Completion", "Done or simulated follow-ups divided by non-cancelled follow-ups due."],
            ["Replies", "Recipients with a later inbound simulator message in the same range."],
            ["Inventory", "End of each day or latest recorded today. Only project filter applies."],
            ["Blank cells", "No observation or no eligible denominator."],
        ],
    )
    for name in ("monthly", "daily"):
        fields = COLUMNS.copy()
        if name == "monthly":
            fields.update({k: EXTRA[k] for k in ("conversion", "completion")})
        yield (
            name.title(),
            [[name.title(), *fields.values()]]
            + [
                [str(row.get("month", row.get("date"))), *[row.get(key, 0) for key in fields]]
                for row in data[name]
            ],
        )
    for name in ("sources", "projects", "owners"):
        yield (
            name.title(),
            [[name.title(), "Leads", "Now won", "Conversion (%)"]]
            + [[r["label"], r["leads"], r["won"], r["conversion"]] for r in data[name]],
        )
    for name in ("funnel", "stages", "outcomes"):
        yield name.title(), [[name.title(), "Count"], *[list(pair) for pair in data[name].items()]]
    yield (
        "Inventory",
        [
            ["Status", "Units"],
            *[list(pair) for pair in (data["inventory"]["counts"] or {}).items()],
        ],
    )


@router.post("/sales/export")
def download(data: Selection, db: DB, actor: Admin, format: Literal["csv", "xlsx"]):
    payload = report(db, actor, data)
    tables = {
        name: [[safe(cell) for cell in row] for row in rows] for name, rows in sections(payload)
    }
    headers = {
        "Content-Disposition": f'attachment; filename="estatepilot-demo-{data.start}-{data.through}.{format}"'
    }
    if format == "csv":
        stream = StringIO()
        writer = csv.writer(stream)
        for rows in tables.values():
            writer.writerows(rows)
            writer.writerow([])
        return Response(
            stream.getvalue().encode("utf-8-sig"), media_type="text/csv", headers=headers
        )
    book = Workbook()
    book.remove(book.active)
    for name, rows in tables.items():
        sheet = book.create_sheet(name)
        sheet.freeze_panes = "B2"
        for row in rows:
            sheet.append(row)
        for cell in sheet[1]:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="107564")
            sheet.column_dimensions[cell.column_letter].width = (
                100 if name == "Summary" and cell.column == 2 else 38 if cell.column == 1 else 24
            )
        if name != "Summary":
            sheet.auto_filter.ref = sheet.dimensions
    output = BytesIO()
    book.save(output)
    return Response(
        output.getvalue(),
        headers=headers,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
