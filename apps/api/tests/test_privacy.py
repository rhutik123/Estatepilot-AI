import os
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from estatepilot.db import engine
from estatepilot.main import app
from estatepilot.models import (
    Audit,
    ContactLink,
    Interaction,
    Lead,
    Login,
    Message,
    Notification,
    Task,
    User,
)
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

pytestmark = pytest.mark.skipif(os.getenv("DB_TESTS") != "1", reason="requires seeded db")


def _login(client: TestClient, username: str) -> None:
    pwd = os.environ[f"DEMO_{username.upper()}_PASSWORD"]
    res = client.post(
        "/api/v1/login",
        json={"username": username, "password": pwd},
        headers={"X-EstatePilot": "1"},
    )
    assert res.status_code == 200


def test_privacy_rbac() -> None:
    sales = TestClient(app)
    _login(sales, "sales")
    assert sales.get("/api/v1/privacy/status").status_code == 403
    assert sales.post("/api/v1/privacy/purge", json={"dry_run": True}, headers={"X-EstatePilot": "1"}).status_code == 403
    assert (
        sales.post(f"/api/v1/privacy/leads/{uuid4()}/anonymize", headers={"X-EstatePilot": "1"}).status_code
        == 403
    )


def test_anonymize_requires_archived_and_scrubs_pii() -> None:
    with Session(engine()) as db:
        sales = db.scalar(select(User).where(User.username == "sales"))
        lead = Lead(
            name="PII Test Buyer",
            phone="+910000000001",
            email="pii-test@example.invalid",
            notes="Sensitive note",
            requirements="3BHK confidential",
            preferred_location="Test Area",
            source="Demo",
            owner_id=sales.id,
            archived=False,
        )
        db.add(lead)
        db.flush()
        lead_id = lead.id
        db.add(Interaction(lead_id=lead_id, actor_id=sales.id, outcome="connected", notes="Private call"))
        db.add(Message(lead_id=lead_id, provider_id=f"pii-{uuid4().hex}", body="Private msg", direction="inbound", status="received"))
        db.add(Task(lead_id=lead_id, channel="call", body="Call PII buyer", resolution="Left voicemail", due=datetime.now(UTC), dedupe=f"pii-{uuid4().hex}"))
        db.add(ContactLink(lead_id=lead_id, contact_digest=uuid4().hex))
        db.add(Notification(user_id=sales.id, kind="inbound_reply", title="Reply", link_kind="leads", link_id=lead_id, dedupe_key=f"pii-{uuid4().hex}"))
        db.commit()

    admin = TestClient(app)
    _login(admin, "admin")

    # Refuses non-archived lead.
    assert (
        admin.post(f"/api/v1/privacy/leads/{lead_id}/anonymize", headers={"X-EstatePilot": "1"}).status_code
        == 409
    )

    # Archive then anonymize.
    assert (
        admin.post(f"/api/v1/leads/{lead_id}/archive/archive", headers={"X-EstatePilot": "1"}).status_code
        == 200
    )
    res = admin.post(f"/api/v1/privacy/leads/{lead_id}/anonymize", headers={"X-EstatePilot": "1"})
    assert res.status_code == 200
    assert res.json()["status"] == "anonymized"

    # Idempotent repeat.
    repeat = admin.post(f"/api/v1/privacy/leads/{lead_id}/anonymize", headers={"X-EstatePilot": "1"})
    assert repeat.json()["status"] == "already_anonymized"

    with Session(engine()) as db:
        refreshed = db.get(Lead, lead_id)
        assert refreshed.name == f"Anonymized Lead {str(lead_id)[:8]}"
        assert refreshed.phone == ""
        assert refreshed.email == ""
        assert refreshed.notes == ""
        assert refreshed.requirements == ""
        assert refreshed.opted_out is True
        assert db.scalar(select(Interaction.notes).where(Interaction.lead_id == lead_id)) == "[redacted]"
        assert db.scalar(select(Message.body).where(Message.lead_id == lead_id)) == "[redacted]"
        assert db.scalar(select(Task.body).where(Task.lead_id == lead_id)) == "[redacted]"
        assert db.scalar(select(ContactLink).where(ContactLink.lead_id == lead_id)) is None
        assert db.scalar(select(Notification).where(Notification.link_id == lead_id)) is None
        assert db.scalar(
            select(Audit).where(Audit.record_id == lead_id, Audit.action == "anonymize")
        ) is not None


def test_purge_dry_run_and_execute() -> None:
    with Session(engine()) as db:
        admin_user = db.scalar(select(User).where(User.username == "admin"))
        old = datetime.now(UTC) - timedelta(days=120)
        db.add(Login(user_id=admin_user.id, digest=f"expired-{uuid4().hex}", expires_at=old))
        db.add(
            Notification(
                user_id=admin_user.id,
                kind="system",
                title="Old read",
                read_at=old,
                dedupe_key=f"old-read-{uuid4().hex}",
            )
        )
        db.commit()

    admin = TestClient(app)
    _login(admin, "admin")
    status = admin.get("/api/v1/privacy/status", params={"notification_days": 90})
    assert status.status_code == 200
    assert status.json()["old_read_notifications"] >= 1

    dry = admin.post(
        "/api/v1/privacy/purge",
        json={"dry_run": True, "notification_days": 90},
        headers={"X-EstatePilot": "1"},
    )
    assert dry.status_code == 200
    assert dry.json()["dry_run"] is True
    assert dry.json()["old_read_notifications"] >= 1

    live = admin.post(
        "/api/v1/privacy/purge",
        json={"dry_run": False, "notification_days": 90},
        headers={"X-EstatePilot": "1"},
    )
    assert live.status_code == 200
    assert live.json()["dry_run"] is False

    after = admin.get("/api/v1/privacy/status", params={"notification_days": 90}).json()
    assert after["old_read_notifications"] == 0
    assert after["expired_sessions"] == 0
