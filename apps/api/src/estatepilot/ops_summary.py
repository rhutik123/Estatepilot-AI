"""Consolidated Accounts & Admin operations summary (least-privilege)."""

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select

from estatepilot.auth import DB, Actor
from estatepilot.models import (
    AttendanceRecord,
    BillDocument,
    Booking,
    FlatHold,
    LoanRecord,
    PayrollRun,
    PayrollSlip,
    Unit,
    User,
)
from estatepilot.rbac import get_roles

router = APIRouter(prefix="/api/v1/ops")


@router.get("/summary")
def operations_summary(db: DB, actor: Actor):
    roles = get_roles(db, actor)
    is_admin = actor.role == "admin" or "admin" in roles
    is_accounts = is_admin or "accounts" in roles
    if not is_accounts:
        raise HTTPException(403, "Accounts or Admin role required")

    # Unit inventory counts
    unit_rows = db.execute(select(Unit.status, func.count(Unit.id)).group_by(Unit.status)).all()
    units_by_status = {status: int(cnt) for status, cnt in unit_rows}

    # Bookings & holds
    pending_bookings = int(
        db.scalar(select(func.count(Booking.id)).where(Booking.status == "pending_approval")) or 0
    )
    approved_bookings = int(
        db.scalar(select(func.count(Booking.id)).where(Booking.status == "approved")) or 0
    )
    approved_value_inr = int(
        db.scalar(
            select(func.coalesce(func.sum(Booking.agreed_price_inr), 0)).where(Booking.status == "approved")
        )
        or 0
    )
    approved_token_inr = int(
        db.scalar(
            select(func.coalesce(func.sum(Booking.token_amount_inr), 0)).where(Booking.status == "approved")
        )
        or 0
    )
    active_holds = int(
        db.scalar(select(func.count(FlatHold.id)).where(FlatHold.status == "active")) or 0
    )

    # Loans
    loan_rows = db.execute(
        select(LoanRecord.status, func.count(LoanRecord.id)).group_by(LoanRecord.status)
    ).all()
    loans_by_status = {status: int(cnt) for status, cnt in loan_rows}

    # Bills (non-archived)
    bill_rows = db.execute(
        select(BillDocument.status, func.count(BillDocument.id), func.coalesce(func.sum(BillDocument.amount_inr), 0))
        .group_by(BillDocument.status)
    ).all()
    bills_by_status = {
        status: {"count": int(cnt), "amount_inr": int(total)} for status, cnt, total in bill_rows
    }
    bills_active_total_inr = sum(
        v["amount_inr"] for k, v in bills_by_status.items() if k in ("recorded", "verified")
    )

    # Admin-only section: never expose HR attendance or payroll figures to non-admin accounts users
    admin_only = None
    if is_admin:
        pending_attendance = int(
            db.scalar(
                select(func.count(AttendanceRecord.id)).where(AttendanceRecord.status == "pending")
            )
            or 0
        )
        draft_runs = int(
            db.scalar(select(func.count(PayrollRun.id)).where(PayrollRun.status == "draft")) or 0
        )
        finalized_runs = int(
            db.scalar(select(func.count(PayrollRun.id)).where(PayrollRun.status == "finalized")) or 0
        )
        finalized_net_inr = int(
            db.scalar(
                select(func.coalesce(func.sum(PayrollSlip.net_pay_inr), 0))
                .join(PayrollRun, PayrollSlip.run_id == PayrollRun.id)
                .where(PayrollRun.status == "finalized")
            )
            or 0
        )
        active_users = int(
            db.scalar(select(func.count(User.id)).where(User.active.is_(True))) or 0
        )
        admin_only = {
            "attendance_pending": pending_attendance,
            "payroll_draft_runs": draft_runs,
            "payroll_finalized_runs": finalized_runs,
            "payroll_finalized_net_inr": finalized_net_inr,
            "active_users": active_users,
        }

    return {
        "units_by_status": units_by_status,
        "bookings": {
            "pending_approval": pending_bookings,
            "approved": approved_bookings,
            "approved_value_inr": approved_value_inr,
            "approved_token_inr": approved_token_inr,
        },
        "active_holds": active_holds,
        "loans_by_status": loans_by_status,
        "bills": {
            "by_status": bills_by_status,
            "active_total_inr": bills_active_total_inr,
        },
        "admin_only": admin_only,
    }
