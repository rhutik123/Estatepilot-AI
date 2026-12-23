"""Local EstatePilot API."""

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from redis import Redis, RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

from estatepilot import (
    agent,
    analytics,
    attendance,
    auth,
    automation,
    bills,
    bookings,
    crm,
    duplicates,
    hierarchy,
    inventory,
    knowledge,
    meta,
    notifications,
    ops_summary,
    payroll,
    privacy,
    qualification,
    rbac,
    reports,
    sheets,
    workspace,
)
from estatepilot.automation import Schedule
from estatepilot.db import Settings, engine
from estatepilot.guard import guard, invalid

app = FastAPI(
    title="EstatePilot AI API",
    version="0.1.0",
    description="Backend API for the EstatePilot AI real-estate sales platform.",
)


@app.get("/api/v1/health", tags=["system"])
async def health_check() -> dict[str, str]:
    """Return a basic liveness response."""
    return {"status": "ok", "service": "estatepilot-api"}


def _check_readiness() -> tuple[int, dict]:
    checks: dict[str, str] = {}
    ok = True
    try:
        with engine().connect() as conn:
            conn.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except SQLAlchemyError:
        checks["database"] = "error"
        ok = False
    try:
        client = Redis.from_url(Schedule().redis_url, socket_timeout=1, socket_connect_timeout=1)
        client.ping()
        client.close()
        checks["redis"] = "ok"
    except RedisError:
        checks["redis"] = "error"
        ok = False
    return (200 if ok else 503), {
        "status": "ready" if ok else "not_ready",
        "service": "estatepilot-api",
        "checks": checks,
    }


@app.get("/api/v1/ready", tags=["system"])
async def readiness_check():
    """Verify PostgreSQL and Redis connectivity with bounded timeouts."""
    code, payload = await run_in_threadpool(_check_readiness)
    return JSONResponse(payload, status_code=code)


app.include_router(auth.router)
app.include_router(crm.router)


app.middleware("http")(guard)
app.add_exception_handler(RequestValidationError, invalid)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=Settings().hosts())
app.include_router(inventory.router)
app.include_router(sheets.router)
app.include_router(qualification.router)
app.include_router(knowledge.router)
app.include_router(agent.router)
app.include_router(automation.router)
app.include_router(meta.router)
app.include_router(analytics.router)
app.include_router(reports.router)
app.include_router(workspace.router)
app.include_router(duplicates.router)
app.include_router(notifications.router)
app.include_router(privacy.router)
app.include_router(rbac.router)
app.include_router(hierarchy.router)
app.include_router(bookings.router)
app.include_router(attendance.router)
app.include_router(payroll.router)
app.include_router(bills.router)
app.include_router(ops_summary.router)
