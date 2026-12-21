"""Minimal FastAPI application for EstatePilot AI Phase 1."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from estatepilot import (
    agent,
    auth,
    automation,
    crm,
    inventory,
    knowledge,
    meta,
    qualification,
    sheets,
)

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


@app.middleware("http")
async def protect_writes(request: Request, call_next):
    if (
        request.url.path != "/api/v1/meta/webhook"
        and request.method not in {"GET", "HEAD", "OPTIONS"}
        and request.headers.get("x-estatepilot") != "1"
    ):
        return JSONResponse({"detail": "Missing application header"}, 403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


app.include_router(inventory.router)
app.include_router(sheets.router)
app.include_router(qualification.router)
app.include_router(knowledge.router)
app.include_router(agent.router)
app.include_router(automation.router)
app.include_router(meta.router)
