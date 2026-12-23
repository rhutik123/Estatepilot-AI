"""Phase 28 tests: admin-only effective-dated salary structures and monthly payroll."""

import os
from datetime import UTC, datetime

import pytest
from estatepilot.db import engine
from estatepilot.main import app
from estatepilot.models import PayrollRun, PayrollSlip, SalaryStructure, User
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


def test_payroll_admin_only_effective_dating_and_finalize() -> None:
    period = "2026-11"
    with Session(engine()) as db:
        sales_user = db.scalar(select(User).where(User.username == "sales"))
        sales_id = sales_user.id
        # Clean any prior test run for this period
        old_run = db.scalar(select(PayrollRun).where(PayrollRun.period_month == period))
        if old_run:
            db.execute(delete(PayrollSlip).where(PayrollSlip.run_id == old_run.id))
            db.delete(old_run)
        db.execute(delete(SalaryStructure).where(SalaryStructure.user_id == sales_id))
        db.commit()

    admin = TestClient(app)
    _login(admin, "admin")
    sales = TestClient(app)
    _login(sales, "sales")

    # Sales is strictly blocked from all payroll endpoints
    assert sales.get("/api/v1/payroll/structures", headers=HDR).status_code == 403
    assert sales.get("/api/v1/payroll/runs", headers=HDR).status_code == 403
    assert (
        sales.post(
            "/api/v1/payroll/runs",
            json={"period_month": period, "working_days": 26},
            headers=HDR,
        ).status_code
        == 403
    )

    # Admin creates two effective-dated salary structures (history preserved)
    r1 = admin.post(
        "/api/v1/payroll/structures",
        json={
            "user_id": str(sales_id),
            "effective_from": datetime(2026, 1, 1, tzinfo=UTC).isoformat(),
            "monthly_base_inr": 30000,
            "allowances_inr": 5000,
            "deductions_inr": 2000,
            "notes": "Initial package",
        },
        headers=HDR,
    )
    assert r1.status_code == 201, r1.text

    r2 = admin.post(
        "/api/v1/payroll/structures",
        json={
            "user_id": str(sales_id),
            "effective_from": datetime(2026, 10, 1, tzinfo=UTC).isoformat(),
            "monthly_base_inr": 40000,
            "allowances_inr": 6000,
            "deductions_inr": 2000,
            "notes": "Revision",
        },
        headers=HDR,
    )
    assert r2.status_code == 201, r2.text

    # Generate payroll run for 2026-11 using full month (should pick the Oct 2026 revision: 40000 + 6000 - 2000 = 44000)
    run_res = admin.post(
        "/api/v1/payroll/runs",
        json={"period_month": period, "working_days": 26, "use_full_month": True},
        headers=HDR,
    )
    assert run_res.status_code == 201, run_res.text
    run_id = run_res.json()["id"]

    # Duplicate run for same month blocked
    assert (
        admin.post("/api/v1/payroll/runs", json={"period_month": period}, headers=HDR).status_code == 409
    )

    detail = admin.get(f"/api/v1/payroll/runs/{run_id}", headers=HDR)
    assert detail.status_code == 200
    sales_slip = next(s for s in detail.json()["slips"] if s["user_id"] == str(sales_id))
    assert sales_slip["base_inr"] == 40000
    assert sales_slip["allowances_inr"] == 6000
    assert sales_slip["deductions_inr"] == 2000
    assert sales_slip["net_pay_inr"] == 44000

    # Finalize run (idempotency guard: second finalize returns 409)
    fin = admin.post(f"/api/v1/payroll/runs/{run_id}/finalize", headers=HDR)
    assert fin.status_code == 200
    assert fin.json()["status"] == "finalized"
    assert admin.post(f"/api/v1/payroll/runs/{run_id}/finalize", headers=HDR).status_code == 409
