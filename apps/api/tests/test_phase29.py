"""Phase 29 tests: Admin/Accounts-only vendor bill repository with non-blocking OCR."""

import os

import pytest
from estatepilot.db import engine
from estatepilot.main import app
from estatepilot.models import BillDocument, User, UserRole
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

pytestmark = pytest.mark.skipif(os.getenv("DB_TESTS") != "1", reason="requires seeded db")
HDR = {"X-EstatePilot": "1"}

TINY_PNG = (
    bytes.fromhex(
        "89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de"
        "0000000c4944415408d763f8cfc000000301010018dd8db0"
    )
    + b"\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _login(client: TestClient, username: str) -> None:
    res = client.post(
        "/api/v1/login",
        json={"username": username, "password": os.environ[f"DEMO_{username.upper()}_PASSWORD"]},
        headers=HDR,
    )
    assert res.status_code == 200


def test_bills_rbac_upload_duplicate_and_verify() -> None:
    with Session(engine()) as db:
        sales_user = db.scalar(select(User).where(User.username == "sales"))
        sales_id = sales_user.id
        # Ensure sales has only 'sales' role initially
        db.execute(delete(UserRole).where(UserRole.user_id == sales_id, UserRole.role == "accounts"))
        db.execute(delete(BillDocument).where(BillDocument.filename == "phase29_cement.png"))
        db.commit()

    admin = TestClient(app)
    _login(admin, "admin")
    sales = TestClient(app)
    _login(sales, "sales")

    # Plain salesperson blocked
    assert sales.get("/api/v1/bills", headers=HDR).status_code == 403
    assert (
        sales.post(
            "/api/v1/bills",
            files={"file": ("phase29_cement.png", TINY_PNG, "image/png")},
            data={"vendor_name": "Cement Co", "category": "material", "amount_inr": "12000"},
            headers=HDR,
        ).status_code
        == 403
    )

    # Reject non-document bytes
    assert (
        admin.post(
            "/api/v1/bills",
            files={"file": ("bad.txt", b"hello world", "text/plain")},
            data={"vendor_name": "Bad Vendor", "category": "other", "amount_inr": "100"},
            headers=HDR,
        ).status_code
        == 422
    )

    # Admin uploads valid PNG bill (OCR non-blocking -> skipped)
    up = admin.post(
        "/api/v1/bills",
        files={"file": ("phase29_cement.png", TINY_PNG, "image/png")},
        data={
            "vendor_name": "Shree Cement",
            "category": "material",
            "amount_inr": "45000",
            "invoice_number": "INV-29-001",
        },
        headers=HDR,
    )
    assert up.status_code == 201, up.text
    bill = up.json()
    bill_id = bill["id"]
    assert bill["ocr_status"] == "skipped"
    assert bill["status"] == "recorded"

    # Duplicate checksum rejected
    dup = admin.post(
        "/api/v1/bills",
        files={"file": ("phase29_cement.png", TINY_PNG, "image/png")},
        data={"vendor_name": "Shree Cement", "category": "material", "amount_inr": "45000"},
        headers=HDR,
    )
    assert dup.status_code == 409

    # Grant 'accounts' role to sales temporarily -> now allowed
    try:
        with Session(engine()) as db:
            db.add(UserRole(user_id=sales_id, role="accounts"))
            db.commit()

        assert sales.get("/api/v1/bills", headers=HDR).status_code == 200
        dl = sales.get(f"/api/v1/bills/{bill_id}/file", headers=HDR)
        assert dl.status_code == 200
        assert dl.headers["content-type"].startswith("image/png")

        ver = sales.patch(
            f"/api/v1/bills/{bill_id}",
            json={"status": "verified", "notes": "Checked invoice"},
            headers=HDR,
        )
        assert ver.status_code == 200
        assert ver.json()["status"] == "verified"
    finally:
        with Session(engine()) as db:
            db.execute(delete(UserRole).where(UserRole.user_id == sales_id, UserRole.role == "accounts"))
            db.commit()
