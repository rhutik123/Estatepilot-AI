"""Local EstatePilot API."""

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from estatepilot import (
    agent,
    analytics,
    auth,
    automation,
    crm,
    duplicates,
    inventory,
    knowledge,
    meta,
    qualification,
    reports,
    sheets,
    workspace,
)
from estatepilot.guard import guard, invalid

app = FastAPI(
    title="EstatePilot AI API",
    version="0.1.0",
    description="Backend API for the EstatePilot AI real-estate sales platform.",
)


@app.get("/api/v1/health", tags=["system"])
async def health_check() -> dict[str, str]:
    """Return a basic liveness response. Dependency readiness comes in a later phase."""
    return {"status": "ok", "service": "estatepilot-api"}


app.include_router(auth.router)
app.include_router(crm.router)


app.middleware("http")(guard)
app.add_exception_handler(RequestValidationError, invalid)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"])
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
