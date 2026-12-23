"""Phase 27 tests: attendance check-in/out with selfie validation, GPS, and admin review."""

import base64
import os

import pytest
from estatepilot.db import engine
from estatepilot.main import app
from estatepilot.models import AttendanceRecord, User, UserProjectScope
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

pytestmark = pytest.mark.skipif(os.getenv("DB_TESTS") != "1", reason="requires seeded db")
HDR = {"X-EstatePilot": "1"}

# Valid 1x1 PNG binary
TINY_PNG_B64 = base64.b64encode(
    bytes.fromhex(
        "89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de"
        "0000000c4944415408d763f8cfc000000301010018dd8d b0".replace(" ", "")
    )
    + b"\x00\x00\x00\x00IEND\xaeB`\x82"
).decode()


def _login(client: TestClient, username: str) -> None:
    res = client.post(
        "/api/v1/login",
        json={"username": username, "password": os.environ[f"DEMO_{username.upper()}_PASSWORD"]},
        headers=HDR,
    )
    assert res.status_code == 200


def test_attendance_mark_photo_review_lifecycle() -> None:
    with Session(engine()) as db:
        sales_user = db.scalar(select(User).where(User.username == "sales"))
        db.execute(delete(UserProjectScope).where(UserProjectScope.user_id == sales_user.id))
        db.execute(delete(AttendanceRecord).where(AttendanceRecord.user_id == sales_user.id))
        db.commit()

    admin = TestClient(app)
    _login(admin, "admin")
    sales = TestClient(app)
    _login(sales, "sales")

    # Reject non-image payload
    bad = sales.post(
        "/api/v1/attendance/mark",
        json={"action": "check_in", "photo_base64": base64.b64encode(b"not-an-image").decode()},
        headers=HDR,
    )
    assert bad.status_code == 422

    # Valid check-in with selfie + GPS
    r = sales.post(
        "/api/v1/attendance/mark",
        json={
            "action": "check_in",
            "latitude": 18.5204,
            "longitude": 73.8567,
            "accuracy_m": 12.5,
            "photo_base64": f"data:image/png;base64,{TINY_PNG_B64}",
            "notes": "Arrived at site",
        },
        headers=HDR,
    )
    assert r.status_code == 201, r.text
    rec = r.json()
    rec_id = rec["id"]
    assert rec["has_photo"] is True
    assert rec["status"] == "pending"

    # Duplicate check-in within 2 min is blocked
    dup = sales.post(
        "/api/v1/attendance/mark",
        json={"action": "check_in"},
        headers=HDR,
    )
    assert dup.status_code == 409

    # Owner and admin can fetch the photo
    p_owner = sales.get(f"/api/v1/attendance/{rec_id}/photo", headers=HDR)
    assert p_owner.status_code == 200
    assert p_owner.headers["content-type"].startswith("image/png")

    p_admin = admin.get(f"/api/v1/attendance/{rec_id}/photo", headers=HDR)
    assert p_admin.status_code == 200

    # Sales appears in /my, blocked from /admin and /review
    my_rows = sales.get("/api/v1/attendance/my", headers=HDR)
    assert my_rows.status_code == 200
    assert any(item["id"] == rec_id for item in my_rows.json()["items"])

    assert sales.get("/api/v1/attendance/admin", headers=HDR).status_code == 403
    assert (
        sales.post(f"/api/v1/attendance/{rec_id}/review", json={"status": "approved"}, headers=HDR).status_code
        == 403
    )

    # Admin sees record and approves it
    adm_rows = admin.get("/api/v1/attendance/admin?status=pending", headers=HDR)
    assert adm_rows.status_code == 200
    assert any(item["id"] == rec_id for item in adm_rows.json()["items"])

    rev = admin.post(
        f"/api/v1/attendance/{rec_id}/review",
        json={"status": "approved", "note": "Verified GPS and selfie"},
        headers=HDR,
    )
    assert rev.status_code == 200, rev.text
    assert rev.json()["status"] == "approved"
    assert rev.json()["review_note"] == "Verified GPS and selfie"
