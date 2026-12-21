# Antigravity task — Phase 1 verification and completion

Work in the `estatepilot-ai` repository. Read `AGENTS.md`, `MASTER_SPEC.md`, `docs/ARCHITECTURE.md` and `docs/PHASE_1.md` first.

## Objective
Complete and verify Phase 1 only. Do not start CRM, property inventory, RAG, LangGraph agents, fine-tuning or real WhatsApp integration.

## Tasks
1. Inspect the existing scaffold. Do not overwrite working files unnecessarily.
2. Check the Docker Compose configuration and improve it only if needed. Keep database, Redis and Ollama ports bound to localhost for development.
3. Check the FastAPI app, Python packaging and health test. Fix issues and explain each change.
4. Add a basic React + Vite + TypeScript frontend in `apps/web` with a minimal EstatePilot landing shell and a visible API health status check. Use current stable compatible packages and commit/update the package lockfile. Do not build the full dashboard yet.
5. Add a small frontend README with exact Windows PowerShell commands.
6. Run backend tests and frontend build. Run `docker compose config` if Docker is available. If a command cannot be run, say so instead of claiming it passed.
7. Update `docs/PHASE_1.md` and the root README with observed results.

## Constraints
- Keep `OLLAMA_BASE_URL` configurable. Do not hardcode a model name or download a large model.
- Do not expose Ollama publicly; keep its host port bound to `127.0.0.1` in local development.
- Do not add a hosted LLM API.
- Do not add real WhatsApp credentials or send messages.
- Do not add fake data that could be mistaken for actual company inventory.
- Keep changes small and explainable.

## Completion report
Return: files changed, exact commands run, test/build results, anything not verified, and the next smallest Phase 2 task. Do not claim production readiness.
