# EstatePilot AI handoff

## Antigravity handoff after Phase 18

You are taking over EstatePilot AI, an AI-powered real estate sales CRM and WhatsApp automation platform.

Project folder

`C:\Users\swast\OneDrive\Desktop\Estatepilot-AI-main`

**Start with an audit only. Wait for my approval before changing code or starting Phase 19.** Preserve completed work. The earlier handoff below is historical. Check its startup instructions against the current README and scripts.

### 1. Understand the project

Read AGENTS.md, MASTER_SPEC.md, README.md, TASKS.md, docs/ARCHITECTURE.md, docs/PHASE_1.md, docs/LOCAL_READINESS.md and all other phase documentation. Inspect verify.py, migrations, frontend and backend source code and automated tests. Compare the actual implementation with the specification and flag discrepancies in the documentation.

### 2. Preserve the architecture

- React, TypeScript and Vite frontend
- Python and FastAPI backend
- PostgreSQL with pgvector and Alembic migrations
- Redis and Celery for background processing
- Ollama for local inference and LangGraph for AI orchestration
- Meta WhatsApp Cloud API adapter and development simulator
- Pytest, Playwright and frontend unit tests
- Windows, Docker Desktop and WSL

Dependencies were previously installed. Check the [local frontend](http://127.0.0.1:5173) and [local API](http://127.0.0.1:8000) and their services before restarting anything. Start missing services using the current documented procedure. Keep live messaging and automation disabled.

### 3. Reported progress through Phase 18

Independently verify completeness. Earlier phases covered authentication, role-based access, admin and salesperson workspaces, lead management and assignment, projects and inventory, local AI lead qualification, multilingual inquiries, document ingestion, OCR, retrieval-augmented generation, WhatsApp simulation, automated follow-ups, human approvals, audit history, background jobs and database backup and restore checks.

**Phase 16 — Sales CRM**

- Daily tasks, scheduled calls, call history and follow-up tracking
- Site visit scheduling and feedback
- Lead activity timeline and sales pipeline
- Server-side search, filtering, sorting and pagination

**Phase 17 — Frontend and sales workspace**

- Redesigned interface, sales workspace and responsive navigation
- Global workspace search and improved lead management
- Mobile layouts and shortcuts

**Phase 18 — Analytics and reporting**

- Live overview, interactive trends, sales funnel and conversion metrics
- Lead source, project and salesperson performance
- Daily calls, first outreach times, visit conversion and follow-up completion
- Inventory history and WhatsApp simulator engagement
- Daily and monthly reports with date, project, salesperson and stage filters
- Admin-only CSV and Excel exports

The latest reported migration is c01800000001_inventory_history.py. Stock history begins at migration time. Keep earlier values unknown.

### 4. Verification baseline

The previous run passed 126 backend tests, 3 frontend unit tests, the production build and a disposable PostgreSQL backup and restore check. Two browser tests exposed a reporting selection reset. After the fix, all 9 browser workflows passed on rerun. Desktop and mobile layouts were also checked.

Revalidate independently. Inspect verify.py before running the comprehensive check from the project root.

~~~powershell
.\.venv\Scripts\python.exe verify.py --beat --restore
~~~

### 5. Working rules

- Preserve working features and role boundaries. Avoid rewrites. Get approval before changing the stack or introducing paid APIs.
- Never reset the development database or delete existing records. Back up the database before migrations.
- Protect credentials, secrets and customer information. Never commit tokens, phone numbers or customer data.
- Use the WhatsApp simulator in development. Never send real messages during testing.
- Keep inference local through the provider interface. Never expose Ollama publicly.
- Label synthetic property and inventory data as demo data. Never invent real property details.
- Explain dependencies before installing them and pin compatible versions in the relevant lockfiles.
- Add tests for new behavior, run regression checks, maintain responsive layouts and update documentation. Report only observed results and identify anything unverified.
- Work on one approved phase at a time.

### 6. First assignment

Audit the whole project against MASTER_SPEC.md. Check local services, user experience, backend integration, test coverage, technical debt, security and production readiness. Passing tests alone do not establish production readiness.

Deliver a concise report covering

1. Product overview and current architecture
2. Completed, partial, missing and broken features by phase
3. Bugs, risks, test gaps and production blockers
4. Local testing steps and demo usernames, with the location of local credentials. Do not print secrets.
5. An estimated completion percentage with the criteria and evidence used
6. A prioritized roadmap from Phase 19 and a detailed proposal for Phase 19

**Stop after the assessment and wait for my approval.**

### 7. Workflow for later phases

For each approved phase, explain the plan, inspect the relevant code, implement the agreed scope and add automated tests. Run regression and browser checks, including both roles where applicable and mobile layouts. Fix regressions, update documentation and report changed files, commands, results and limitations. Wait for approval before starting another phase.

---

## Historical handoff through Phase 15

The following notes describe earlier versions. Their references to the latest implementation, remaining work and local setup may be outdated.

## Phase 15 multilingual extraction and scanned retrieval

Latest tested implementation 3aa631a on local main. Use git log -1 --oneline for the current documentation checkpoint. No push. Keep WhatsApp simulated and automation disabled. Use Resume locally in HANDOFF.md and the optional OCR section in README.md. This PC has tesserocr 2.13.0 in the project venv, checksum-verified packs under .venv/tessdata and ESTATEPILOT_TESSDATA in ignored .env. Restart ingestion workers to pick it up. Existing native documents need re-indexing.

Changed API language, OCR, knowledge and retrieval modules, tests and fixtures, experiments/phase14.py and Phase 15 data, setup scripts, verify.py, optional dependency lock and docs. No migrations or training. Exact location and timeline spans improved on 32 development cases. Fresh 16-case transfer at fixed rules got 6/8 locations, 9/12 timelines and 15/16 intents. See experiments/PHASE15.md for commands and caveats.

python verify.py --beat --restore passed 119 Python tests with both native scans, two Node tests, Vite build, three browser tests, sustained Beat and restore. The initial run hit shared login throttling in two CRM tests. Tests now use distinct time windows with an explicit 429 assertion. Production limits are unchanged. Six experiment tests also passed separately including the new split. Ruff, pip check and git diff --check passed.

Next freeze independent cases for unfamiliar locations and written durations before tuning further. Expand OCR fixtures with additional fonts, degraded scans and multi-column layouts. No real brochures or customer data used. OCR accuracy on those inputs is unknown.

## Historical Phase 14 synthetic evaluation and scanned retrieval

Latest tested implementation b683f3b on local main. Use git log -1 --oneline for the documentation checkpoint. No push. Keep WhatsApp simulated, automation disabled and data synthetic. Local Docker services were restarted. See HANDOFF.md under Resume locally for API and web commands. No new model weights, schema changes or dependencies.

Changes include experiments/phase14* and test_phase14.py, API language, qualification and retrieval modules, Qualification.tsx, PDF fixtures and language, CRM, retrieval and OCR tests, verify.py and documentation. See experiments/PHASE14.md for commands and interpretation. Explicit contact refusals and declined offers suppress priority points without updating consent.

Development Marathi improved from 7/14 to 14/14. Independent synthetic evaluation at 03cebc8 scored 28/32 overall and 7/8 Marathi but missed 4/8 contact refusals. Follow-up promotion rules pass the deterministic 88-case regression with 16/16 stops. Both sets are now seen. No new blind estimate. Human review remains essential.

python verify.py --beat --restore passed 95 Python tests, two Node tests, the Vite build, three browser tests, migration checks, sustained Beat and disposable restore. After the promotion change python verify.py --backend passed 103 with one optional Beat skip. Ruff passed on changed Python files. Mixed English scans retained page citations for four query languages after a failed replacement. No native Devanagari OCR claim.

Next freeze fresh multilingual cases for indirect refusals, false alarms, ambiguous dates and fabricated locations before tuning. Measure stop recall separately from intent, then benchmark native-script scan quality on synthetic fixtures with manually verified transcriptions. No real customer material or messaging authorized.

## Historical Phase 13 synthetic qualification and retrieval

Latest tested implementation 7b19272 on local main. Use git log -1 --oneline for the documentation checkpoint. No push. Supersedes earlier service and process notes. Only Ollama, PostgreSQL and Redis were started persistently for this phase. Follow Resume locally below to run the application. WhatsApp stayed simulated and automation disabled.

Changes span experiments/PHASE13.md and accompanying fixtures, scripts and JSON results, API language, intent, inference, qualification, agent and retrieval modules, API tests, web Qualification.tsx, verify.py and environment documentation. No schema or dependency changes. The ignored local .env selects qwen2.5:1.5b for qualification and retains qwen2.5:0.5b for chat. Installation defaults remain opt-in. No fine-tuning this phase.

The 48 regression examples all matched explicit rules. On the 24 developer-visible paraphrases the extra intent pass improved the 1.5B result from 7 to 18 correct. The 0.5B refined run scored 11. No automated action should rely on the suggestions. Synthetic RAG checks cover source pages, project isolation, rejected claims and multilingual queries over English text.

With the virtual environment active, python verify.py --beat --restore passed migrations, 63 Python tests, disposable restore, two Node tests, Vite build and three browser tests. After limiting visit priority to rule evidence, 21 focused tests and Ruff passed, then python verify.py --backend passed 62 with one optional sustained Beat test skipped.

Next freeze fresh synthetic paraphrases and gold spans before changing rules. Focus on Marathi complaints, declines and callback versus visit confusion. Run both tags with the commands in experiments/PHASE13.md. Broader OCR and authorized document testing remain open. Keep real messages disabled.

## Historical pre-Phase 13 state
Last verified implementation commit `286eea4310b2310f9483a71f123f7889cc801fb2`. Started from d7d4268. Run `git status --short --branch` and `git log -1 --oneline` for the current documentation checkpoint. Local main only. Read AGENTS.md, MASTER_SPEC.md, docs/ARCHITECTURE.md, docs/PHASE_1.md, ARCHITECTURE.md and TASKS.md. Keep WhatsApp in simulator mode and all data synthetic. No deployment or real sends.

The local PostgreSQL volume was upgraded in place to aeefc821ffc0. The existing 18 demo leads have 18 backfilled ownership records. Docker services, Vite and the refreshed Uvicorn API were running at handoff. Health through http://127.0.0.1:5173/api/v1/health returned ok. API launcher PID 11156 and Vite PID 8508 were observed on this PC. Verify process ownership again before stopping anything. Test workers were temporary. Persistent workers and Beat are not running. AUTOMATION_ENABLED remains false.

## Resume locally
See README.md for installation, secrets, model setup and simulator operation. For an existing setup, start only missing services in separate terminals.

```powershell
docker compose up -d --wait
.\.venv\Scripts\Activate.ps1
python -m alembic upgrade head
python -m alembic check
python -m uvicorn estatepilot.main:app --no-access-log
```

Use `npm.cmd --prefix apps/web run dev` for Vite. Credentials for admin and sales are in ignored .env. Keep POSTGRES_PORT=55432 because native PostgreSQL occupies 5432. Never display the contents of .env. Do not reset volumes.

PDF indexing now requires the document worker and Beat. Keep the dispatch switch off unless locally testing simulation. Use one scheduler and separate queues in activated terminals.

```powershell
python -m celery -A estatepilot.worker:app worker -Q estatepilot --pool=solo --loglevel=INFO
python -m celery -A estatepilot.worker:app worker -Q estatepilot.documents --pool=solo --hostname=documents@%h --loglevel=INFO
python -m celery -A estatepilot.worker:app beat --loglevel=INFO
```

## Milestones and decisions
- c7041e7 automation.py and test_scheduling.py. Explicit step order, per-lead locks, retry savepoints, terminal cancellation, local working days and hours. Approval and worker gates recheck eligibility.
- 9e176a3 knowledge.py, ingest.py, parse_pdf.py, worker.py and Knowledge.tsx. PostgreSQL holds queued PDFs. A separate Celery worker runs a timed extraction process. The previous good version stays searchable after a failed upload.
- 50f5f01 experiments/challenge.json and evaluate.py. New synthetic holdouts yielded 27/48 LoRA versus 16/48 frozen. The local Qwen path including rules got intent 5/12, location 12/12 and budget 11/12. No change to application model weights.
- 66cdd2c CRM, accounts, assignment and qualification review history, Team.tsx and Qualification.tsx. Redis drafts expire in ten minutes. Human decisions preserve structured evidence without raw text or name field. Reversible archive pauses future work.
- be05c80 analytics.py, Dashboard.tsx and guard.py. SQL dashboard aggregates and shared Redis counters. Local rate-limit fallback on broker failure.
- e4bfbe1 duplicates.py and Team.tsx. Admin review, no automatic merge.
- 6473802 delivery.py, meta.py, verify.py and scheduling tests. Shared delivery envelope. Worker instantiates only the simulator. Meta tests are offline.
- 286eea4 restore comparison, opt-out guard for agent call proposals and docs/LOCAL_READINESS.md. Individual graph approvals remain deliberate.

## Verification
Run `.venv/Scripts/python verify.py --beat --restore` with Docker Desktop, Edge, npm dependencies, local Qwen and All-MiniLM, and ports 18000 and 15173 available. Uses disposable PostgreSQL and Redis containers, independent test counters and a Vite production preview. Can run alongside the demo. Last run passed all 30 Python tests, both Node checks, production build and three Edge scenarios. Restore matched schema revision, 23 leads, 7 tasks, 4 messages, 15 chunks, 5760 total vector dimensions and 23 assignments. The temporary dump disappeared with the test container. Regular verify.py omits the extra wall-clock Beat test and restore. Ruff and Compose config passed.

The initial wall-clock test inherited another test's document queue. Explicit queue selection fixed that, and two full runs then passed. Overlapping dispatch, opt-out race, quiet hours, retry exhaustion, session revocation, cross-owner filtering, evidence replay, duplicate review, long PDF processing, bilingual OCR and mocked webhook checks have regression coverage.

## Remaining work
1. Obtain authorized brochure fixtures and expected page citations before measuring real retrieval quality. Extend OCR and extraction evaluation to the actual languages and layouts. Keep review-only AI.
2. Paginate editable lists at source while preserving filtered export semantics. Profile large datasets and run sustained concurrent workloads before production. See docs/LOCAL_READINESS.md for privacy, retention, CI and recovery decisions.
3. Keep Meta disconnected. Real verification needs separate authorization, business credentials, approved templates, consent mapping, policy checks and reconciliation. No real messaging in this development environment.
4. Update tracking files and commit each tested milestone locally.
194ce80 parent. Generated 1152 synthetic queries. Two dataset and scoring tests passed. Baseline Ollama 0.5B got 9/48 intent correct. No sends. Next — improve multilingual grounding and compare models.
0a9f578 parent. language.py, qualification API and UI, tests and benchmark. 14 language and scoring checks and production build passed. Small Qwen with rules scored 46/48 including two inference failures, versus model-only 10/48. Development cases were visible. Next — complete model comparison and RAG checks.
8f7bfe4 parent. retrieval.py and knowledge.py require evidence before selection. 57 backend tests passed, 1 optional Beat test skipped. Synthetic five-page demo exercised exact citations, wrong project, failed version, restricted and unsupported questions. Next — finish local model comparison.
fe6b899 parent. 3 dataset tests passed. Qwen 1.5B got 48/48 regression but 7/24 transfer, dedicated prompt 19/24. Next — verify a guarded classifier fallback.
dcaebde parent. Qwen 1.5B scored 18/24 vs 11/24 for 0.5B. Simulator full verification passed 63 Python, 2 Node, build and 3 browser tests. Final priority guard rerun passed 62 with optional Beat skipped. Next — freeze independent multilingual cases.
4ed6061 parent. Phase 14 dataset checks passed 2 tests. No Phase 13 exact overlaps. Next — measure local Qwen before changing application code.
0c9d86c parent. 8 passed covering mixed scans, manual review and evaluation. Baseline 36/56, Marathi 7/14, stops 0/8. Next improve refusal signals.
4c8b77b parent. 35 focused tests and build passed. Development intents 56/56, stops 8/8. Fresh 32 inquiries frozen with 3 split tests passed. Next evaluate without tuning.
9cb22b3 parent. Full simulator suite with Beat and restore passed 95 Python, 2 Node, Vite and 3 browser checks. Next record independent scores.
03cebc8 parent. Independent 28/32 intents and 4/8 stops. Subsequent rule regression 16/16 stops. Backend 103 passed with optional sustained Beat skipped. Next handoff.
bdeca0c parent. 32 new inquiries across four languages. Five evaluation tests passed. Next baseline and scan fixtures.
378a613 parent. 55 focused tests passed. Phase 15 locations 8 to 12 of 12 and timelines 1 to 9 of 9. Next test scanned native pages.
9351ada parent. 13 OCR and inference tests passed including both exact synthetic native transcriptions. Next verify RAG.
194d577 parent. Six evaluation tests passed with 16 additional new examples. Next measure transfer without retuning.
fbf320d parent. 119 Python, 2 Node, Vite and 3 browser tests passed with local OCR, Beat and restore. Next record transfer scores.
