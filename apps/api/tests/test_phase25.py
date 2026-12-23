import os
from uuid import uuid4

import pytest
from estatepilot.db import engine
from estatepilot.main import app
from estatepilot.models import Audit, Project, Unit, User
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

pytestmark = pytest.mark.skipif(os.getenv("DB_TESTS") != "1", reason="requires seeded db")


def _login(client: TestClient, username: str, password: str | None = None) -> None:
    pwd = password or os.environ[f"DEMO_{username.upper()}_PASSWORD"]
    res = client.post(
        "/api/v1/login",
        json={"username": username, "password": pwd},
        headers={"X-EstatePilot": "1"},
    )
    assert res.status_code == 200


def test_multirole_rbac_and_project_scope_isolation() -> None:
    with Session(engine()) as db:
        sales = db.scalar(select(User).where(User.username == "sales"))
        projects = db.scalars(select(Project).order_by(Project.name)).all()
        assert len(projects) >= 2
        sales_id = sales.id
        proj_a, proj_b = projects[0].id, projects[1].id

    admin = TestClient(app)
    _login(admin, "admin")
    sales_client = TestClient(app)
    _login(sales_client, "sales")

    # Non-admin cannot modify RBAC.
    assert (
        sales_client.put(
            f"/api/v1/rbac/users/{sales_id}",
            json={"roles": ["admin"]},
            headers={"X-EstatePilot": "1"},
        ).status_code
        == 403
    )

    # Admin assigns multi-role + explicit project scope to Project A only.
    res = admin.put(
        f"/api/v1/rbac/users/{sales_id}",
        json={
            "roles": ["sales", "attendance", "accounts"],
            "permissions": ["view", "create", "edit"],
            "project_ids": [str(proj_a)],
            "reason": "Phase 25 scope test",
        },
        headers={"X-EstatePilot": "1"},
    )
    assert res.status_code == 200
    body = res.json()
    assert set(body["roles"]) == {"sales", "attendance", "accounts"}
    assert body["project_ids"] == [str(proj_a)]

    # Sales can inspect Project A hierarchy, but gets 403 on Project B.
    assert sales_client.get(f"/api/v1/hierarchy/projects/{proj_a}").status_code == 200
    assert sales_client.get(f"/api/v1/hierarchy/projects/{proj_b}").status_code == 403

    # Audit log captured before/after data and reason.
    with Session(engine()) as db:
        audit = db.scalar(
            select(Audit)
            .where(Audit.record_id == sales_id, Audit.action == "rbac_update")
            .order_by(Audit.created_at.desc())
        )
        assert audit is not None
        assert audit.after_data is not None
        assert audit.reason == "Phase 25 scope test"


def test_hierarchy_crud_and_unit_status_override() -> None:
    with Session(engine()) as db:
        proj = db.scalars(select(Project).order_by(Project.name)).first()
        unit = db.scalars(select(Unit).where(Unit.project_id == proj.id)).first()
        proj_id, unit_id = proj.id, unit.id

    admin = TestClient(app)
    _login(admin, "admin")

    site_name = f"Site {uuid4().hex[:6]}"
    site = admin.post(
        "/api/v1/hierarchy/sites",
        json={"project_id": str(proj_id), "name": site_name, "address": "Demo Road"},
        headers={"X-EstatePilot": "1"},
    )
    assert site.status_code == 201
    site_id = site.json()["id"]

    bld = admin.post(
        "/api/v1/hierarchy/buildings",
        json={"site_id": site_id, "name": "Tower Z"},
        headers={"X-EstatePilot": "1"},
    )
    assert bld.status_code == 201
    bld_id = bld.json()["id"]

    flr = admin.post(
        "/api/v1/hierarchy/floors",
        json={"building_id": bld_id, "number": 1, "label": "First Floor"},
        headers={"X-EstatePilot": "1"},
    )
    assert flr.status_code == 201

    tree = admin.get(f"/api/v1/hierarchy/projects/{proj_id}")
    assert tree.status_code == 200
    assert any(s["name"] == site_name for s in tree.json()["sites"])

    # Manual unit status override supports blocked & booking_pending_approval with mandatory reason.
    assert (
        admin.post(
            f"/api/v1/hierarchy/units/{unit_id}/override-status",
            json={"status": "blocked", "reason": "x"},
            headers={"X-EstatePilot": "1"},
        ).status_code
        == 422
    )
    ov = admin.post(
        f"/api/v1/hierarchy/units/{unit_id}/override-status",
        json={"status": "booking_pending_approval", "reason": "Awaiting admin sign-off"},
        headers={"X-EstatePilot": "1"},
    )
    assert ov.status_code == 200
    assert ov.json()["status"] == "booking_pending_approval"

    with Session(engine()) as db:
        audit = db.scalar(
            select(Audit)
            .where(Audit.record_id == unit_id, Audit.action == "status_override")
            .order_by(Audit.created_at.desc())
        )
        assert audit is not None
        assert audit.after_data["status"] == "booking_pending_approval"
        assert audit.reason == "Awaiting admin sign-off"


def test_first_login_password_change_clears_flag() -> None:
    admin = TestClient(app)
    _login(admin, "admin")
    uname = f"emp_{uuid4().hex[:6]}"
    init_pwd = "InitialPass12345!"
    new_pwd = "UpdatedPass12345!"

    created = admin.post(
        "/api/v1/users",
        json={"username": uname, "password": init_pwd},
        headers={"X-EstatePilot": "1"},
    )
    assert created.status_code == 201
    uid = created.json()["id"]

    flagged = admin.put(
        f"/api/v1/rbac/users/{uid}",
        json={"roles": ["sales"], "must_change_password": True},
        headers={"X-EstatePilot": "1"},
    )
    assert flagged.status_code == 200

    emp = TestClient(app)
    _login(emp, uname, init_pwd)
    assert emp.get("/api/v1/rbac/me").json()["must_change_password"] is True

    changed = emp.post(
        "/api/v1/rbac/change-password",
        json={"current_password": init_pwd, "new_password": new_pwd},
        headers={"X-EstatePilot": "1"},
    )
    assert changed.status_code == 200
    assert emp.get("/api/v1/rbac/me").json()["must_change_password"] is False
