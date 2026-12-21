# Instructions for coding agents

- Read `MASTER_SPEC.md`, `docs/ARCHITECTURE.md` and `docs/PHASE_1.md` before changing code.
- Work only on the explicitly assigned phase/task. Do not scaffold the whole product in one pass.
- Preserve the chosen architecture: React/Vite/TypeScript, FastAPI, PostgreSQL+pgvector, Redis/Celery, Ollama, LangGraph, Meta WhatsApp Cloud API adapter.
- Do not substitute a hosted LLM API for the local model path unless the user explicitly approves a change.
- Keep inference behind a provider interface. Never expose the Ollama service publicly.
- Never invent real property details. Synthetic prices/inventory must be labelled demo data.
- Never send real WhatsApp messages in development. Use the simulator unless a task explicitly authorizes real integration and credentials are configured.
- Never commit secrets, tokens, phone numbers or customer PII.
- Add tests for new behavior and run the relevant test suite before declaring a task done.
- Do not claim a feature works unless you ran it and observed the result. Report unverified items honestly.
- Prefer small, reviewable changes. Explain changed files, commands run, test results and remaining issues.
- Do not add dependencies without explaining why. Pin compatible versions in the relevant lockfile when dependency installation begins.
