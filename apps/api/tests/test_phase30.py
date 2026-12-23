"""Phase 30 tests: least-privilege consolidated Accounts & Admin operations summary."""

import os

import pytest
from estatepilot.db import engine
from estatepilot.main import app
from estatepilot.models import User, UserRole
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

pytestmark = pytest.mark.skipif(os.getenv("DB_TESTS") != "1", reason="requires seeded db")
HDR = {"X-EstatePilot": "1"}


def _login(client: TestClient, username: str) -> None:
    res = client.post(
        "/api/v1/login",
        json={"username": username, "password": os.environ[f"DEMO_{username.upper()}_PASSWORD"]},
        headers=HDR,
    )
    assert res.status_code == 200


def test_ops_summary_least_privilege() -> None:
    with Session(engine()) as db:
        sales_user = db.scalar(select(User).where(User.username == "sales"))
        sales_id = sales_user.id
        db.execute(delete(UserRole).where(UserRole.user_id == sales_id, UserRole.role == "accounts"))
        db.commit()

    admin = TestClient(app)
    _login(admin, "admin")
    sales = TestClient(app)
    _login(sales, "sales")

    # Plain salesperson cannot access ops summary
    assert sales.get("/api/v1/ops/summary", headers=HDR).status_code == 403

    # Admin receives full summary including admin_only HR/payroll metrics
    adm_res = admin.get("/api/v1/ops/summary", headers=HDR)
    assert adm_res.status_code == 200, adm_res.text
    adm_data = adm_res.json()
    assert "bookings" in adm_data
    assert "bills" in adm_data
    assert adm_data["admin_only"] is not None
    assert "payroll_finalized_net_inr" in adm_data["admin_only"]
    assert "attendance_pending" in adm_data["admin_only"]

    # Accounts role gets finance summary but admin_only is strictly None
    try:
        with Session(engine()) as db:
            db.add(UserRole(user_id=sales_id, role="accounts"))
            db.commit()

        acc_res = sales.get("/api/v1/ops/summary", headers=HDR)
        assert acc_res.status_code == 200, acc_res.text
        acc_data = acc_res.json()
        assert "bookings" in acc_data
        assert "bills" in acc_data
        assert acc_data["admin_only"] is None
    finally:
        with Session(engine()) as db:
            db.execute(delete(UserRole).where(UserRole.user_id == sales_id, UserRole.role == "accounts"))
            db.commit()
