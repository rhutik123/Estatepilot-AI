"""Phase 26 tests: customers, flat holds, bookings approval workflow, and loans."""

import os
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from estatepilot.db import engine
from estatepilot.main import app
from estatepilot.models import FlatHold, Project, Unit, User, UserProjectScope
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


def _seed_project_and_unit(prefix: str):
    suffix = uuid4().hex[:6]
    with Session(engine()) as db:
        proj = Project(name=f"{prefix} {suffix}", location="Pune", amenities="", description="")
        db.add(proj)
        db.flush()
        unit = Unit(
            project_id=proj.id,
            building="A",
            number=f"101-{suffix}",
            kind="residential",
            configuration="2BHK",
            area_sqft=950,
            price_inr=6500000,
            status="available",
        )
        db.add(unit)
        db.commit()
        return proj.id, unit.id


def test_customer_hold_booking_loan_lifecycle() -> None:
    proj_id, unit_id = _seed_project_and_unit("Phase26 Heights")
    with Session(engine()) as db:
        sales_user = db.scalar(select(User).where(User.username == "sales"))
        sales_id = sales_user.id
        db.execute(delete(UserProjectScope).where(UserProjectScope.user_id == sales_id))
        db.commit()
    admin = TestClient(app)
    _login(admin, "admin")
    sales = TestClient(app)
    _login(sales, "sales")

    # Sales creates two customers
    r = sales.post(
        "/api/v1/bookings/customers",
        json={"full_name": "Asha Buyer", "phone": "9000000001", "project_id": str(proj_id)},
        headers=HDR,
    )
    assert r.status_code == 201, r.text
    cust1 = r.json()["id"]

    r = sales.post(
        "/api/v1/bookings/customers",
        json={"full_name": "Other Buyer", "phone": "9000000002", "project_id": str(proj_id)},
        headers=HDR,
    )
    assert r.status_code == 201
    cust2 = r.json()["id"]

    # Sales places a hold
    r = sales.post(
        "/api/v1/bookings/holds",
        json={"unit_id": str(unit_id), "customer_id": cust1, "hold_hours": 24, "notes": "Token call"},
        headers=HDR,
    )
    assert r.status_code == 201, r.text
    hold_id = UUID(r.json()["id"])

    # Double hold is blocked
    assert (
        sales.post(
            "/api/v1/bookings/holds",
            json={"unit_id": str(unit_id), "customer_id": cust2, "hold_hours": 24},
            headers=HDR,
        ).status_code
        == 409
    )

    # Booking by another customer while held is blocked
    assert (
        sales.post(
            "/api/v1/bookings",
            json={"unit_id": str(unit_id), "customer_id": cust2, "agreed_price_inr": 6500000},
            headers=HDR,
        ).status_code
        == 409
    )

    # Booking by the holding customer succeeds and converts the hold
    r = sales.post(
        "/api/v1/bookings",
        json={
            "unit_id": str(unit_id),
            "customer_id": cust1,
            "agreed_price_inr": 6400000,
            "token_amount_inr": 100000,
            "payment_mode": "upi",
        },
        headers=HDR,
    )
    assert r.status_code == 201, r.text
    booking_id = r.json()["id"]
    assert r.json()["status"] == "pending_approval"

    with Session(engine()) as db:
        assert db.get(FlatHold, hold_id).status == "converted"
        assert db.get(Unit, unit_id).status == "booking_pending_approval"

    # Sales cannot approve
    assert sales.post(f"/api/v1/bookings/{booking_id}/approve", json={"reason": "ok"}, headers=HDR).status_code == 403

    # Admin approves
    r = admin.post(f"/api/v1/bookings/{booking_id}/approve", json={"reason": "Token verified"}, headers=HDR)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "approved"
    with Session(engine()) as db:
        assert db.get(Unit, unit_id).status == "booked"

    # Loan tracking
    r = sales.post(
        "/api/v1/bookings/loans",
        json={"booking_id": booking_id, "bank_name": "SBI", "loan_amount_inr": 4500000},
        headers=HDR,
    )
    assert r.status_code == 201, r.text
    loan_id = r.json()["id"]

    r = sales.patch(
        f"/api/v1/bookings/loans/{loan_id}",
        json={"status": "sanctioned", "application_ref": "SBI-2026-001"},
        headers=HDR,
    )
    assert r.status_code == 200, r.text
    assert r.json()["sanctioned_at"] is not None

    r = sales.patch(
        f"/api/v1/bookings/loans/{loan_id}",
        json={"status": "disbursed"},
        headers=HDR,
    )
    assert r.status_code == 200
    assert r.json()["disbursed_at"] is not None

    # Admin cancels booking -> unit returns to available
    r = admin.post(
        f"/api/v1/bookings/{booking_id}/cancel",
        json={"reason": "Customer requested cancellation"},
        headers=HDR,
    )
    assert r.status_code == 200, r.text
    with Session(engine()) as db:
        assert db.get(Unit, unit_id).status == "available"


def test_hold_release_and_expiry_and_scope() -> None:
    proj_a_id, unit_a_id = _seed_project_and_unit("Phase26 Scope A")
    _proj_b_id, unit_b_id = _seed_project_and_unit("Phase26 Scope B")

    with Session(engine()) as db:
        sales_user = db.scalar(select(User).where(User.username == "sales"))
        sales_id = sales_user.id
        db.execute(delete(UserProjectScope).where(UserProjectScope.user_id == sales_id))
        db.add(UserProjectScope(user_id=sales_id, project_id=proj_a_id))
        db.commit()

    try:
        admin = TestClient(app)
        _login(admin, "admin")
        sales = TestClient(app)
        _login(sales, "sales")

        # Sales blocked from creating hold on out-of-scope project B
        cust = sales.post(
            "/api/v1/bookings/customers",
            json={"full_name": "Scoped Buyer", "project_id": str(proj_a_id)},
            headers=HDR,
        ).json()
        assert (
            sales.post(
                "/api/v1/bookings/holds",
                json={"unit_id": str(unit_b_id), "customer_id": cust["id"]},
                headers=HDR,
            ).status_code
            == 403
        )

        # Hold on A, then release
        hold = sales.post(
            "/api/v1/bookings/holds",
            json={"unit_id": str(unit_a_id), "customer_id": cust["id"], "hold_hours": 1},
            headers=HDR,
        ).json()
        r = sales.post(
            f"/api/v1/bookings/holds/{hold['id']}/release",
            json={"reason": "Buyer changed unit"},
            headers=HDR,
        )
        assert r.status_code == 200
        with Session(engine()) as db:
            assert db.get(Unit, unit_a_id).status == "available"

        # Hold on A, force expired timestamp, run admin sweep
        hold2 = sales.post(
            "/api/v1/bookings/holds",
            json={"unit_id": str(unit_a_id), "customer_id": cust["id"], "hold_hours": 1},
            headers=HDR,
        ).json()
        with Session(engine()) as db:
            db.get(FlatHold, UUID(hold2["id"])).expires_at = datetime.now(UTC) - timedelta(hours=2)
            db.commit()

        assert sales.post("/api/v1/bookings/holds/expire-overdue", headers=HDR).status_code == 403
        sweep = admin.post("/api/v1/bookings/holds/expire-overdue", headers=HDR)
        assert sweep.status_code == 200
        assert sweep.json()["expired"] >= 1
        with Session(engine()) as db:
            assert db.get(Unit, unit_a_id).status == "available"
    finally:
        with Session(engine()) as db:
            db.execute(delete(UserProjectScope).where(UserProjectScope.user_id == sales_id))
            db.commit()
