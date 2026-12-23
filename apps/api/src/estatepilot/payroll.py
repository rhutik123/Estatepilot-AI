"""Admin-only effective-dated salary structures and monthly payroll runs."""

import calendar
import re
from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

from estatepilot.auth import DB, Admin
from estatepilot.models import (
    AttendanceRecord,
    Audit,
    PayrollRun,
    PayrollSlip,
    SalaryStructure,
    User,
)

router = APIRouter(prefix="/api/v1/payroll")
PERIOD_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def _month_bounds(period_month: str) -> tuple[datetime, datetime]:
    if not PERIOD_RE.match(period_month):
        raise HTTPException(422, "period_month must be in YYYY-MM format")
    year, month = map(int, period_month.split("-"))
    last_day = calendar.monthrange(year, month)[1]
    start = datetime(year, month, 1, tzinfo=UTC)
    end = datetime(year, month, last_day, 23, 59, 59, tzinfo=UTC)
    return start, end


@router.get("/structures")
def list_structures(db: DB, actor: Admin, user_id: UUID | None = None):
    stmt = select(SalaryStructure)
    if user_id:
        stmt = stmt.where(SalaryStructure.user_id == user_id)
    rows = db.scalars(stmt.order_by(SalaryStructure.effective_from.desc()).limit(200)).all()
    users = {u.id: u.username for u in db.scalars(select(User)).all()}
    return {
        "items": [
            {
                "id": s.id,
                "user_id": s.user_id,
                "username": users.get(s.user_id, ""),
                "effective_from": s.effective_from,
                "monthly_base_inr": s.monthly_base_inr,
                "allowances_inr": s.allowances_inr,
                "deductions_inr": s.deductions_inr,
                "notes": s.notes,
            }
            for s in rows
        ],
        "total": len(rows),
    }


class StructureInput(BaseModel):
    user_id: UUID
    effective_from: datetime
    monthly_base_inr: int = Field(gt=0)
    allowances_inr: int = Field(default=0, ge=0)
    deductions_inr: int = Field(default=0, ge=0)
    notes: str = Field(default="", max_length=300)


@router.post("/structures", status_code=201)
def create_structure(data: StructureInput, db: DB, actor: Admin):
    target = db.get(User, data.user_id)
    if not target:
        raise HTTPException(404, "User not found")
    eff = data.effective_from if data.effective_from.tzinfo else data.effective_from.replace(tzinfo=UTC)
    row = SalaryStructure(
        user_id=target.id,
        created_by_id=actor.id,
        effective_from=eff,
        monthly_base_inr=data.monthly_base_inr,
        allowances_inr=data.allowances_inr,
        deductions_inr=data.deductions_inr,
        notes=data.notes.strip(),
    )
    db.add(row)
    db.flush()
    db.add(
        Audit(
            actor_id=actor.id,
            entity="salary_structures",
            action="insert",
            record_id=row.id,
            after_data={
                "user_id": str(target.id),
                "effective_from": eff.isoformat(),
                "monthly_base_inr": row.monthly_base_inr,
            },
        )
    )
    db.commit()
    return {
        "id": row.id,
        "user_id": row.user_id,
        "username": target.username,
        "effective_from": row.effective_from,
        "monthly_base_inr": row.monthly_base_inr,
        "allowances_inr": row.allowances_inr,
        "deductions_inr": row.deductions_inr,
        "notes": row.notes,
    }


@router.get("/runs")
def list_runs(db: DB, actor: Admin):
    runs = db.scalars(select(PayrollRun).order_by(PayrollRun.period_month.desc()).limit(100)).all()
    slips = db.scalars(select(PayrollSlip)).all() if runs else []
    totals: dict[UUID, tuple[int, int]] = {}
    for sl in slips:
        cnt, amt = totals.get(sl.run_id, (0, 0))
        totals[sl.run_id] = (cnt + 1, amt + sl.net_pay_inr)
    return {
        "items": [
            {
                "id": r.id,
                "period_month": r.period_month,
                "working_days": r.working_days,
                "status": r.status,
                "finalized_at": r.finalized_at,
                "slip_count": totals.get(r.id, (0, 0))[0],
                "total_net_inr": totals.get(r.id, (0, 0))[1],
            }
            for r in runs
        ],
        "total": len(runs),
    }


class RunInput(BaseModel):
    period_month: str = Field(min_length=7, max_length=7)
    working_days: int = Field(default=26, ge=1, le=31)
    use_full_month: bool = False


@router.post("/runs", status_code=201)
def create_run(data: RunInput, db: DB, actor: Admin):
    start, end = _month_bounds(data.period_month)
    if db.scalar(select(PayrollRun).where(PayrollRun.period_month == data.period_month)):
        raise HTTPException(409, f"Payroll run for {data.period_month} already exists")

    run = PayrollRun(
        period_month=data.period_month,
        working_days=data.working_days,
        status="draft",
        created_by_id=actor.id,
    )
    db.add(run)
    db.flush()

    active_users = db.scalars(select(User).where(User.active.is_(True))).all()
    created_slips = 0
    for u in active_users:
        struct = db.scalar(
            select(SalaryStructure)
            .where(SalaryStructure.user_id == u.id, SalaryStructure.effective_from <= end)
            .order_by(SalaryStructure.effective_from.desc())
            .limit(1)
        )
        if not struct:
            continue
        if data.use_full_month:
            present_days = data.working_days
        else:
            att = db.scalars(
                select(AttendanceRecord.recorded_at).where(
                    AttendanceRecord.user_id == u.id,
                    AttendanceRecord.action == "check_in",
                    AttendanceRecord.status == "approved",
                    AttendanceRecord.recorded_at >= start,
                    AttendanceRecord.recorded_at <= end,
                )
            ).all()
            present_days = min(data.working_days, len({ts.date() for ts in att}))

        ratio = present_days / data.working_days
        base_pay = round(struct.monthly_base_inr * ratio)
        allow_pay = round(struct.allowances_inr * ratio)
        deduct_pay = struct.deductions_inr if present_days > 0 else 0
        net = max(0, base_pay + allow_pay - deduct_pay)
        db.add(
            PayrollSlip(
                run_id=run.id,
                user_id=u.id,
                structure_id=struct.id,
                present_days=present_days,
                base_inr=base_pay,
                allowances_inr=allow_pay,
                deductions_inr=deduct_pay,
                net_pay_inr=net,
            )
        )
        created_slips += 1

    db.add(
        Audit(
            actor_id=actor.id,
            entity="payroll_runs",
            action="payroll_generated",
            record_id=run.id,
            after_data={"period_month": run.period_month, "slip_count": created_slips},
        )
    )
    db.commit()
    return {"id": run.id, "period_month": run.period_month, "status": run.status, "slip_count": created_slips}


@router.get("/runs/{run_id}")
def get_run(run_id: UUID, db: DB, actor: Admin):
    run = db.get(PayrollRun, run_id)
    if not run:
        raise HTTPException(404, "Payroll run not found")
    slips = db.scalars(select(PayrollSlip).where(PayrollSlip.run_id == run.id)).all()
    users = {u.id: u.username for u in db.scalars(select(User)).all()}
    return {
        "id": run.id,
        "period_month": run.period_month,
        "working_days": run.working_days,
        "status": run.status,
        "finalized_at": run.finalized_at,
        "slips": [
            {
                "id": sl.id,
                "user_id": sl.user_id,
                "username": users.get(sl.user_id, ""),
                "present_days": sl.present_days,
                "base_inr": sl.base_inr,
                "allowances_inr": sl.allowances_inr,
                "deductions_inr": sl.deductions_inr,
                "net_pay_inr": sl.net_pay_inr,
            }
            for sl in slips
        ],
    }


@router.post("/runs/{run_id}/finalize")
def finalize_run(run_id: UUID, db: DB, actor: Admin):
    run = db.get(PayrollRun, run_id, with_for_update=True)
    if not run:
        raise HTTPException(404, "Payroll run not found")
    if run.status == "finalized":
        raise HTTPException(409, "Payroll run is already finalized")
    run.status = "finalized"
    run.finalized_at = datetime.now(UTC)
    db.add(
        Audit(
            actor_id=actor.id,
            entity="payroll_runs",
            action="payroll_finalized",
            record_id=run.id,
            before_data={"status": "draft"},
            after_data={"status": "finalized"},
        )
    )
    db.commit()
    return {"id": run.id, "status": run.status, "finalized_at": run.finalized_at}
