from estatepilot.automation import eligible

"""One selected operation per graph run. Writes use a durable approval record."""

from datetime import UTC, datetime
from typing import Literal, TypedDict
from uuid import UUID

from fastapi import APIRouter, HTTPException
from langgraph.graph import END, START, StateGraph
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import select

from estatepilot.auth import DB, Actor
from estatepilot.crm import find, next_due, scope
from estatepilot.inference import InferenceError, provider, qualification_provider
from estatepilot.knowledge import Question, ask
from estatepilot.models import AgentRun, Lead, Project, Task, Unit
from estatepilot.qualification import qualify

router = APIRouter(prefix="/api/v1/agent")
writes = {"update_lead", "create_followup"}


class Request(BaseModel):
    tool: Literal[
        "search_properties",
        "get_project_details",
        "get_lead_details",
        "qualify_lead",
        "generate_message",
        "search_knowledge_base",
        "update_lead",
        "create_followup",
    ]
    text: str = Field(default="", max_length=400)
    due: AwareDatetime | None = None
    stage: (
        Literal["new", "contacted", "qualified", "site_visit_scheduled", "negotiation", "nurture"]
        | None
    ) = None


class State(TypedDict, total=False):
    tool: str
    status: str
    output: dict


class Draft(BaseModel):
    greeting: Literal["Hello", "Hi", "Good day"]
    topic: Literal["requirements", "visit", "callback"]


def read(data, db, actor, lead):
    match data.tool:
        case "get_lead_details":
            return {
                "stage": lead.stage,
                "requirements": lead.requirements,
                "budget_inr": lead.budget_inr,
                "next_followup": db.scalar(next_due(lead.id)),
            }
        case "search_properties":
            stmt = (
                select(
                    Project.name,
                    Unit.number,
                    Unit.building,
                    Unit.price_inr,
                    Unit.status,
                    Unit.configuration,
                )
                .join(Unit)
                .where(Unit.status == "available")
            )
            if lead.min_budget_inr:
                stmt = stmt.where(Unit.price_inr >= lead.min_budget_inr)
            if lead.property_type:
                stmt = stmt.where(Unit.kind == lead.property_type)
            if lead.budget_inr:
                stmt = stmt.where(Unit.price_inr <= lead.budget_inr)
            if data.text:
                stmt = stmt.where(Unit.configuration.icontains(data.text, autoescape=True))
            return {"demo_matches": [dict(r) for r in db.execute(stmt.limit(10)).mappings()]}
        case "qualify_lead":
            model = qualification_provider()
            return qualify(
                data.text or lead.requirements,
                model,
                refine=bool(model.config.ollama_qualification_model),
            )
        case "generate_message":
            draft = provider().generate(
                "Select a polite greeting and follow-up topic for this stage: " + lead.stage, Draft
            )
            topics = {
                "visit": "Would you like to arrange a visit?",
                "callback": "When would you prefer a call?",
                "requirements": "What property features matter most to you?",
            }
            return {"draft": draft.greeting + ", " + topics[draft.topic], "sent": False}
        case "get_project_details" | "search_knowledge_base":
            if not lead.project_id:
                raise HTTPException(422, "Assign a project first")
            if data.tool == "search_knowledge_base":
                if len(data.text) < 3:
                    raise HTTPException(422, "Enter a question")
                return ask(lead.project_id, Question(question=data.text), db, actor)
            project = db.get(Project, lead.project_id)
            return {
                "name": project.name,
                "location": project.location,
                "amenities": project.amenities,
            }


def graph(execute):
    builder = StateGraph(State)
    builder.add_node("read", lambda state: {"output": execute(), "status": "completed"})
    builder.add_node("propose", lambda state: {"status": "pending"})
    builder.add_conditional_edges(
        START, lambda s: "propose" if s["tool"] in writes else "read", ["propose", "read"]
    )
    builder.add_edge("read", END)
    builder.add_edge("propose", END)
    return builder.compile()


@router.post("/{lead_id}")
def run(lead_id: UUID, data: Request, db: DB, actor: Actor):
    lead = find(db, actor, lead_id)
    if data.tool == "create_followup" and not eligible(lead):
        raise HTTPException(409, "Follow-ups are stopped for this lead")
    if data.tool == "update_lead" and not data.stage:
        raise HTTPException(422, "Choose a stage")
    if data.tool == "create_followup" and (not data.due or data.due <= datetime.now(UTC)):
        raise HTTPException(422, "Choose a future time")
    args = (
        data.model_dump(mode="json", include={"due", "stage"}, exclude_none=True)
        if data.tool in writes
        else {}
    )
    record = AgentRun(
        actor_id=actor.id,
        lead_id=lead.id,
        tool=data.tool,
        status="failed",
        arguments=args,
        snapshot=lead.updated_at,
    )
    try:
        state = graph(lambda: read(data, db, actor, lead)).invoke({"tool": data.tool})
        record.status = state["status"]
    except (InferenceError, HTTPException) as exc:
        db.add(record)
        db.commit()
        if isinstance(exc, HTTPException):
            raise
        raise HTTPException(503, "Local inference failed") from exc
    db.add(record)
    db.commit()
    return {"id": record.id, "status": record.status, "output": state.get("output", args)}


@router.get("/{lead_id}")
def history(lead_id: UUID, db: DB, actor: Actor):
    find(db, actor, lead_id)
    return (
        db.execute(
            select(
                AgentRun.id, AgentRun.tool, AgentRun.status, AgentRun.arguments, AgentRun.created_at
            )
            .where(AgentRun.actor_id == actor.id, AgentRun.lead_id == lead_id)
            .order_by(AgentRun.created_at.desc())
            .limit(50)
        )
        .mappings()
        .all()
    )


@router.post("/{key}/{decision}")
def decide(key: UUID, decision: Literal["approve", "reject"], db: DB, actor: Actor):
    record = db.scalar(
        select(AgentRun).where(AgentRun.id == key, AgentRun.actor_id == actor.id).with_for_update()
    )
    if not record or record.status != "pending":
        raise HTTPException(409, "No pending approval")
    lead = db.scalar(scope(actor).where(Lead.id == record.lead_id).with_for_update())
    if not lead:
        raise HTTPException(404, "Lead unavailable")
    record.status = "rejected"
    if decision == "approve":
        if lead.updated_at != record.snapshot:
            raise HTTPException(409, "Lead changed. Review a new proposal.")
        if record.tool == "update_lead":
            lead.stage = record.arguments["stage"]
        elif record.tool == "create_followup":
            if not eligible(lead):
                raise HTTPException(409, "Follow-ups are stopped for this lead")
            due = datetime.fromisoformat(record.arguments["due"])
            if due <= datetime.now(UTC):
                raise HTTPException(409, "Follow-up expired")
            db.add(
                Task(
                    lead_id=lead.id,
                    due=due,
                    channel="call",
                    body="Call customer",
                    dedupe=str(record.id),
                )
            )
            lead.updated_at = datetime.now(UTC)
        else:
            raise HTTPException(403)
        record.status = "approved"
    db.commit()
    return {"status": record.status}
