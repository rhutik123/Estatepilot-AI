import os
from datetime import UTC, datetime, timedelta

import pytest
from estatepilot.db import engine
from estatepilot.main import app
from estatepilot.models import Lead, Task, User
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

pytestmark = pytest.mark.skipif(os.getenv("DB_TESTS") != "1", reason="requires seeded db")


def _login(client: TestClient, username: str) -> None:
    pwd = os.environ[f"DEMO_{username.upper()}_PASSWORD"]
    res = client.post("/api/v1/login", json={"username": username, "password": pwd}, headers={"X-EstatePilot": "1"})
    assert res.status_code == 200


def test_audit_search_rbac_and_pagination() -> None:
    client = TestClient(app)
    _login(client, "sales")
    assert client.get("/api/v1/audit/search").status_code == 403

    _login(client, "admin")
    res = client.get("/api/v1/audit/search", params={"limit": 5, "offset": 0})
    assert res.status_code == 200
    body = res.json()
    assert body["total"] >= 1
    assert len(body["items"]) <= 5

    filtered = client.get("/api/v1/audit/search", params={"entity": "users", "action": "login"})
    assert filtered.status_code == 200
    assert all(r["entity"] == "users" and r["action"] == "login" for r in filtered.json()["items"])


def test_notifications_sync_and_read_isolation() -> None:
    with Session(engine()) as db:
        sales = db.scalar(select(User).where(User.username == "sales"))
        lead = db.scalar(select(Lead).where(Lead.owner_id == sales.id, ~Lead.archived))
        due = datetime.now(UTC) - timedelta(hours=2)
        task = Task(
            lead_id=lead.id,
            channel="call",
            body="Overdue notification check",
            due=due,
            status="pending",
            dedupe=f"notif-test-{due.timestamp()}",
        )
        db.add(task)
        db.commit()

    sales_client = TestClient(app)
    _login(sales_client, "sales")
    first = sales_client.get("/api/v1/notifications")
    assert first.status_code == 200
    data = first.json()
    assert data["unread"] >= 1
    target = next(i for i in data["items"] if "Overdue notification check" in i["detail"])

    # Sync is idempotent on repeated fetch.
    second = sales_client.get("/api/v1/notifications")
    assert sum(1 for i in second.json()["items"] if "Overdue notification check" in i["detail"]) == 1

    # Another user cannot mark sales' notification read.
    admin_client = TestClient(app)
    _login(admin_client, "admin")
    assert (
        admin_client.post(f"/api/v1/notifications/{target['id']}/read", headers={"X-EstatePilot": "1"}).status_code
        == 404
    )

    assert (
        sales_client.post(f"/api/v1/notifications/{target['id']}/read", headers={"X-EstatePilot": "1"}).status_code
        == 200
    )
    assert sales_client.post("/api/v1/notifications/read-all", headers={"X-EstatePilot": "1"}).status_code == 200
    assert sales_client.get("/api/v1/notifications", params={"unread_only": "true"}).json()["items"] == []
