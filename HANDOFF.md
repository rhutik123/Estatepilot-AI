# EstatePilot AI handoff

## Current checkpoint
Latest verified code commit `db5c4f18d62ee7cb2d9ee4a4abcf63c32e440bd9`. Baseline `1a62439`. Local main branch only. Run `git status --short --branch` and `git log -1 --oneline` to include the subsequent documentation checkpoint. No remote push.

Read AGENTS.md, MASTER_SPEC.md, docs/ARCHITECTURE.md, docs/PHASE_1.md, ARCHITECTURE.md and TASKS.md before changes. The original Phase 1 prompt is historical. The user authorized incremental development across phases. No deployment, destructive operations or real sends.

## What changed
- apps/api/src/estatepilot contains the FastAPI routes, session and audit guards, SQLAlchemy models, seed, Ollama providers, graph, PDF and OCR pipeline, simulator, Celery worker and isolated Meta adapter.
- migrations/versions contains seven revisions through 515e9b129cd2. PostgreSQL keeps business records and vectors. Redis carries worker jobs. See ARCHITECTURE.md for component boundaries.
- apps/web/src contains the live client and forms. apps/api/tests, apps/web/tests and verify.py exercise the stack. See requirements.lock and apps/web/package-lock.json.
- experiments/ contains a synthetic dataset, training script and measured classifier results. ml-requirements.lock is isolated. The adapter and base weights live under ignored .venv/ml locally.
- Docker Compose binds on loopback. PostgreSQL uses 55432 because native PostgreSQL occupies 5432. The current ignored .env has generated demo login passwords and local model names. Do not print or commit it.

## Resume on this PC
Check http://127.0.0.1:5173 first. Vite and Uvicorn were started in hidden local processes. To stop them, confirm the processes listening on 5173 and 8000 belong to this checkout before stopping them. No worker or Beat process was left running. Use README.md for clean installation, model pulls, simulation and test commands.

```powershell
docker compose up -d --wait
.\.venv\Scripts\Activate.ps1
python -m alembic upgrade head
python -m alembic check
python -m estatepilot.seed
python -m uvicorn estatepilot.main:app --no-access-log
```

In a second terminal run `npm.cmd --prefix apps/web run dev`. Use admin or sales and the matching password from .env. Do not reset the populated volume. Use only synthetic contacts and inventory. Ollama is private. The scheduler is opt-in and simulator-only.

## Verification
With ports 8000 and 5173 free, Docker and both models running, run `.venv/Scripts/python verify.py`. Last clean run passed migrations, schema check, seed, all 18 Python tests, two Node tests, production web build and three Edge scenarios. The third created a lead, approved an agent call, enrolled a sequence and verified cancellation on reply. It uses a disposable database. Also ran `docker compose config -q`, `.venv/Scripts/ruff check apps/api verify.py`, pip check and a temporary Celery solo worker with Redis and the automation switch off. The current local web server returned HTTP 200 and proxied health returned ok.

Qwen 2.5 0.5B initially confused configuration and timeline. Grounded field rules corrected the synthetic Pune example. All-MiniLM produced 384 dimensions. A two-page synthetic brochure yielded a correct page-2 citation. A rasterized English PDF exercised OCR. These checks do not establish commercial accuracy. See experiments/README.md for separate CPU training results.

## Next work in order
1. Review the open list in TASKS.md. Add isolated worker and Beat tests for retries, overlapping sweeps, quiet-hour boundaries and opt-outs racing with dispatch. Keep WHATSAPP_MODE=simulator.
2. Move indexing into a bounded isolated worker with observable job status. Test longer PDFs and multilingual scans. Evaluate citations against authorized brochures when available.
3. Add reviewed qualification evidence, assignment history and retention controls. Keep AI suggestions review-only. Review audit coverage of bulk changes, access logging and larger data pagination.
4. Keep Meta disconnected. The mocked template adapter and signed webhook tests passed. Live verification requires credentials, authorized contact mapping, approved templates, policy review and separate authorization. Never send from this development environment.
5. Run verify.py, update tracking files and commit each coherent milestone locally.
d7d4268 parent. automation.py, worker.py, step order migration and verify.py. Clean verification passed 23 backend, 2 Node, build and 3 Edge workflows. Beat due time advanced in test with real worker, broker and simulator. Next — queue PDF indexing.
c7041e7 parent. Document migration, ingest.py, parse_pdf.py, worker and Knowledge.tsx. Clean verification passed 24 backend, 2 Node, build, 3 Edge. Real Celery processed 15 pages. Tested bilingual OCR, unsupported question, failed replacement and cited answer. Next — broaden model evaluation and persist reviewed evidence.
9e176a3 parent. Ran experiments/train.py --challenge and evaluate.py. CPU frozen 16/48, LoRA 27/48, local Ollama extraction intent 5/12, location 12/12 and budget 11/12. No production model change. Next — reviewed evidence and assignment tracking.
50f5f01 parent. CRM and account APIs, evidence, archive and UI. Fresh verification passed 26 Python, 2 Node, production build and 3 Edge workflows. Reviews require Redis. Restore stays paused. Next — server analytics and shared throttling.
66cdd2c parent. analytics.py, Dashboard.tsx, guard.py. Full clean run passed 28 Python, 2 Node, build and 3 Edge. Two separate Redis clients shared one counter. Role filter tested. Next — admin duplicate review.
be05c80 parent. Admin duplicate UI, pair migration and audit, isolated browser Redis counters. Clean verify passed 29 backend, 2 Node, build and 3 browser workflows. Next — sustained Beat and offline adapter checks.
e4bfbe1 parent. verify.py --beat passed all 30 backend, 2 Node, 3 Edge and production build. Two 30-second Beat intervals each dispatched one ordered simulator step. Meta template, challenge and out-of-order events used mocks only. Next — backup restore and readiness review.
6473802 parent. verify.py --beat --restore passed 30 Python, 2 Node, production build and 3 Edge tests. Disposable restore compared migration version, counts and vector dimensions. Added docs/LOCAL_READINESS.md. Demo DB upgraded to aeefc821ffc0 and host API refreshed. Next — record final status and outstanding external inputs.
