# Phase 1 — Foundation

## Goal
Create a clean, reproducible repository and prove that the local infrastructure and minimal FastAPI service start correctly. Do not implement CRM, RAG, agents or WhatsApp sending in Phase 1.

## Deliverables
- [x] Initial repository structure
- [x] Master specification and architecture notes
- [x] Environment variable template
- [x] Docker Compose for PostgreSQL/pgvector, Redis and Ollama
- [x] Minimal FastAPI app with health endpoint
- [x] Minimal health test
- [ ] User runs the stack on their PC and confirms results
- [x] Initialize React/Vite frontend in the next implementation task

## Prerequisites
- Docker Desktop (Linux containers)
- Python 3.12 or newer
- Git
- PowerShell on Windows

## PowerShell setup
Run from the extracted `estatepilot-ai` directory:

```powershell
Copy-Item .env.example .env

docker compose up -d postgres redis ollama

docker compose ps

py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e ".[dev]"

uvicorn estatepilot.main:app --reload --app-dir apps/api/src
```

In another PowerShell window:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/api/v1/health
```

Expected response:

```json
{"status":"ok","service":"estatepilot-api"}
```

Run tests:

```powershell
python -m pytest
```

Stop infrastructure without deleting data:

```powershell
docker compose down
```

Delete local database/model data only when intentionally resetting the environment:

```powershell
docker compose down -v
```

## Notes
- Ollama starts without downloading a model. Model selection comes after a hardware smoke test; do not pull a large model blindly.
- The default `.env` values are for local development only.
- The current API health check does not yet verify database or model health. Readiness checks will be added when those integrations are implemented.
Verification update — Node 26 and Python 3.12. React initialization, npm test, npm run build, pytest, docker compose config -q and proxied GET /api/v1/health passed. See root README for locked installation.
