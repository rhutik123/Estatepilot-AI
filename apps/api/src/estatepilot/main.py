"""Minimal FastAPI application for EstatePilot AI Phase 1."""

from fastapi import FastAPI

app = FastAPI(
    title="EstatePilot AI API",
    version="0.1.0",
    description="Backend API for the EstatePilot AI real-estate sales platform.",
)


@app.get("/api/v1/health", tags=["system"])
async def health_check() -> dict[str, str]:
    """Return a basic liveness response. Dependency readiness comes in a later phase."""
    return {"status": "ok", "service": "estatepilot-api"}
