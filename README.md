# EstatePilot AI

AI-powered real-estate sales and automation platform. See [`MASTER_SPEC.md`](MASTER_SPEC.md) for the full product specification and [`docs/PHASE_1.md`](docs/PHASE_1.md) for setup instructions.

## Current status

Phase 1 scaffold only: a minimal FastAPI liveness endpoint and local infrastructure services. CRM, RAG, agentic workflows, fine-tuning and WhatsApp sending are not implemented yet.

## Quick start (Windows PowerShell)

```powershell
Copy-Item .env.example .env
docker compose up -d postgres redis ollama
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -e ".[dev]"
uvicorn estatepilot.main:app --reload --app-dir apps/api/src
```

Open `http://127.0.0.1:8000/docs` or test `http://127.0.0.1:8000/api/v1/health`.

## Local model note

Ollama is included as a private local service, but no model is downloaded by default. Select a small quantized model only after checking local memory/VRAM and measuring responsiveness. Cloud deployment requires a separately provisioned private inference host; the cloud application cannot use the developer PC's GPU.
