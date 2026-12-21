from estatepilot.delivery import Delivery

"""Meta adapter. No outbound route or development network transport."""

import hmac
import re

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field, SecretStr, ValidationError
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from estatepilot.auth import DB
from estatepilot.automation import Schedule, cancel
from estatepilot.models import ContactLink, Lead, Message, WebhookEvent

router = APIRouter(prefix="/api/v1/meta")


class Meta(Schedule):
    meta_whatsapp_access_token: SecretStr = SecretStr("")
    meta_whatsapp_phone_number_id: str = ""
    meta_whatsapp_business_account_id: str = ""
    meta_whatsapp_verify_token: SecretStr = SecretStr("")
    meta_app_secret: SecretStr = SecretStr("")
    meta_graph_version: str = ""


class MetaWhatsAppCloudProvider:
    def __init__(self, config: Meta, transport: httpx.BaseTransport):
        if config.app_env == "development" and not isinstance(transport, httpx.MockTransport):
            raise ValueError("Development transport must be mocked")
        self.config = config
        self.transport = transport

    def send(self, db, request: Delivery) -> str:
        request.validate()
        if not request.recipient or not request.language or not request.template:
            raise ValueError("An explicit recipient and approved template are required")
        return self.send_template(
            request.recipient,
            request.template,
            request.language,
            request.parameters,
            approved=request.approved,
            consent=request.consent,
        )

    def send_template(
        self, recipient, name, language, parameters, *, approved: bool, consent: bool
    ):
        cfg = self.config
        token = cfg.meta_whatsapp_access_token.get_secret_value()
        if not (
            approved
            and consent
            and token
            and cfg.whatsapp_mode == "meta"
            and cfg.meta_whatsapp_phone_number_id.isdigit()
            and re.fullmatch(r"v\d+\.\d+", cfg.meta_graph_version)
        ):
            raise ValueError("Missing permission or provider configuration")
        template = {"name": name, "language": {"code": language}}
        if parameters:
            template["components"] = [
                {"type": "body", "parameters": [{"type": "text", "text": v} for v in parameters]}
            ]
        with httpx.Client(transport=self.transport, timeout=10) as client:
            result = client.post(
                f"https://graph.facebook.com/{cfg.meta_graph_version}/{cfg.meta_whatsapp_phone_number_id}/messages",
                headers={"Authorization": "Bearer " + token},
                json={
                    "messaging_product": "whatsapp",
                    "to": recipient,
                    "type": "template",
                    "template": template,
                },
            )
            result.raise_for_status()
            return result.json()["messages"][0]["id"]


def settings():
    cfg = Meta()
    if cfg.whatsapp_mode != "meta" or not all(
        [
            cfg.meta_app_secret.get_secret_value(),
            cfg.meta_whatsapp_verify_token.get_secret_value(),
            cfg.meta_whatsapp_phone_number_id,
            cfg.meta_whatsapp_business_account_id,
        ]
    ):
        raise HTTPException(404)
    return cfg


@router.get("/webhook", response_class=PlainTextResponse)
def challenge(request: Request):
    cfg = settings()
    params = request.query_params
    if params.get("hub.mode") != "subscribe" or not hmac.compare_digest(
        params.get("hub.verify_token", "").encode(),
        cfg.meta_whatsapp_verify_token.get_secret_value().encode(),
    ):
        raise HTTPException(403)
    return params.get("hub.challenge", "")


class Event(BaseModel):
    id: str = Field(min_length=1, max_length=256)
    status: str = ""
    sender: str = Field(default="", alias="from")
    text: dict[str, str] = {}


class Value(BaseModel):
    metadata: dict
    messages: list[Event] = []
    statuses: list[Event] = []


class Change(BaseModel):
    value: Value


class Entry(BaseModel):
    id: str
    changes: list[Change]


class Envelope(BaseModel):
    entry: list[Entry]


def ingest(db, cfg, raw, signature):
    secret = cfg.meta_app_secret.get_secret_value().encode()
    expected = "sha256=" + hmac.digest(secret, raw, "sha256").hex()
    if not secret or not hmac.compare_digest(expected.encode(), signature.encode()):
        raise HTTPException(403)
    try:
        envelope = Envelope.model_validate_json(raw)
    except ValidationError as exc:
        raise HTTPException(422, "Invalid webhook") from exc
    for entry in envelope.entry:
        for change in entry.changes:
            value = change.value
            if (
                entry.id != cfg.meta_whatsapp_business_account_id
                or value.metadata.get("phone_number_id") != cfg.meta_whatsapp_phone_number_id
            ):
                raise HTTPException(403)
            for category, items in [("inbound", value.messages), ("status", value.statuses)]:
                for item in items:
                    key = f"{category}:{item.id}:{item.status}"
                    stmt = (
                        insert(WebhookEvent)
                        .values(event_key=key, category=category, status=item.status)
                        .on_conflict_do_nothing()
                        .returning(WebhookEvent.id)
                    )
                    if not db.scalar(stmt):
                        continue
                    if category == "status":
                        msg = db.scalar(
                            select(Message).where(Message.provider_id == item.id).with_for_update()
                        )
                        order = ["sent", "failed", "delivered", "read"]
                        if (
                            msg
                            and item.status in order
                            and (
                                msg.status not in order
                                or order.index(item.status) > order.index(msg.status)
                            )
                        ):
                            msg.status = item.status
                        continue
                    contact = hmac.digest(secret, item.sender.encode(), "sha256").hex()
                    lead = db.scalar(
                        select(Lead)
                        .join(ContactLink)
                        .where(ContactLink.contact_digest == contact)
                        .with_for_update()
                    )
                    if lead and item.sender:
                        body = item.text.get("body", "")
                        lead.paused = True
                        if body.strip().lower() in {"stop", "unsubscribe"}:
                            lead.opted_out = True
                            lead.consent_at = None
                        cancel(db, lead.id)
                        db.add(
                            Message(
                                lead_id=lead.id,
                                provider_id=item.id,
                                direction="inbound",
                                body=body,
                                status="received",
                            )
                        )
    db.commit()


@router.post("/webhook")
async def webhook(request: Request, db: DB):
    cfg = settings()
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > 512000:
            raise HTTPException(413)
    ingest(db, cfg, bytes(body), request.headers.get("x-hub-signature-256", ""))
    return {"ok": True}
