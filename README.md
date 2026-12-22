# EstatePilot AI
Local development workspace. See [progress](PROGRESS.md), [architecture](ARCHITECTURE.md) and [requirements](MASTER_SPEC.md).

## Windows setup
Use Docker Desktop with Linux containers, Python 3.12 and Node 26. From the repository root in PowerShell run

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d postgres redis ollama
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.lock -e ".[dev]"
npm.cmd --prefix apps/web ci
```

Use the [frontend instructions](apps/web/README.md) in another terminal. API docs run at http://127.0.0.1:8000/docs. Stop servers with Ctrl+C and services with `docker compose down`.

Keep .env private. Match POSTGRES_PORT (default 55432) and DATABASE_URL. The supplied example is for isolated local development only. Redis uses 6379 and Ollama uses 11434 on loopback. Model names start empty. Leave WhatsApp in simulator mode.

Health indicates API liveness only. Start with the simulator disabled for scheduled work. See the simulator section to enable local scheduling.

## Demo setup
Before seeding set two distinct random passwords (14+ characters) in .env under DEMO_ADMIN_PASSWORD and DEMO_SALES_PASSWORD. Usernames are admin and sales. Run the following before starting the API.

```powershell
python -m alembic upgrade head
python -m alembic check
python -m estatepilot.seed
$env:DB_TESTS='1'
python -m pytest -q
python -m uvicorn estatepilot.main:app --no-access-log
```

Use DB_TESTS only against the local seeded demo. Seeding skips populated databases. Editing .env after seeding does not reset passwords.
Sign in with admin or sales using the corresponding local .env password. The workspace supports creating and editing leads, logging calls and browsing projects and units. Admins can edit inventory. All records are demo data.
Admins can export filtered units or leads as an XLSX or CSV template. Replace demo rows, use project names and salesperson usernames, preview mappings and confirm. One sheet, 2 MB, 40 columns, 1000 data rows. Duplicate buyer names require manual review. No updates through import.

## Team and lead data
Admins can create salesperson accounts and inspect recent changes under Team & audit. Additional salespeople start with no assigned leads. In the lead form expand Demo contact and preferences. Keep contact fields blank unless using synthetic records. Use the Overview tab for filtered stage, conversion and follow-up metrics.

## Local inquiry review
Run `docker compose exec ollama ollama pull qwen2.5:0.5b` and `docker compose exec ollama ollama pull all-minilm`. Set OLLAMA_CHAT_MODEL=qwen2.5:0.5b and OLLAMA_EMBEDDING_MODEL=all-minilm in .env and restart the API. Open Add lead and expand Review inquiry with local AI. Use synthetic text only. Suggestions are fallible and never applied automatically.

## Brochures
Under Projects select a project in Brochures. Admins can upload trusted local PDFs (5 MB, 40 pages, 150 chunks maximum). Use the same filename to publish a new version. Only the latest successfully indexed version for the configured model is searched. Uploads are queued in PostgreSQL. Run Beat and the separate document worker below to index them. The UI polls every three seconds. Failed uploads keep the last successfully indexed version searchable. Sparse pages run through local RapidOCR with a 90-second subprocess timeout. If text is still inadequate, indexing stops for manual review. Use the configured 384-dimensional model. Retrieval displays a selected excerpt with page and version. Verify it against the source. Set $env:LIVE_MODELS="1" in addition to DB_TESTS for the synthetic PDF integration test on a fresh demo.
Edit a lead and open Sales assistant to run one selected tool. Review pending proposals there. Approval refreshes the lead, so save other edits first. Drafts are never sent.

## Simulator
Edit a lead and expand Follow-ups. Admins can build sequences with cumulative minute delays, call tasks and templates using {name}. Record demo consent and approve once per version. Saving changes cancels pending tasks. A reply or pause cancels future tasks. Resume cannot revive them. Opt-out is permanent.

For PDF indexing, leave AUTOMATION_ENABLED=false and WHATSAPP_MODE=simulator. Start the following in separate activated terminals. Use one Beat process. To opt in to simulated task dispatch, set AUTOMATION_ENABLED=true in .env.

```powershell
python -m celery -A estatepilot.worker:app worker -Q estatepilot --pool=solo --loglevel=INFO
python -m celery -A estatepilot.worker:app worker -Q estatepilot.documents --pool=solo --hostname=documents@%h --loglevel=INFO
python -m celery -A estatepilot.worker:app beat --loglevel=INFO
```

Beat checks every 30 seconds. Simulated messages execute 09:00–19:00 Asia/Kolkata by default. Set AUTOMATION_ENABLED=false to stop dispatch. No outbound provider is enabled.
Meta is offline-only in development. The separate transport accepts approved templates and requires consent. Live use remains disconnected. It needs an authorized WABA, Graph API version, approved templates, private credentials, contact mapping, policy checks, shared webhook rate limiting and authorized end-to-end testing. Never log webhook query strings.
The [separate training experiment](experiments/README.md) has its own environment and lockfile.

## Full local regression
With both models configured, Docker running, Edge installed, both dependency sets installed, and test ports 15173 and 18000 free, run `python verify.py` in the activated project environment. It creates a disposable loopback PostgreSQL container and a separate temporary Redis broker, migrates, seeds, runs live-model pytest, Node tests, the production build and Playwright workflows, then stops both temporary containers. It does not reset the demo database.


Set WORKING_DAYS to a JSON array of weekday numbers (Monday 0 through Sunday 6). OPENING_HOUR is inclusive and CLOSING_HOUR exclusive in WORKING_TIMEZONE. Defaults allow simulated messages daily from 09:00 through 18:59. Calls become due outside these hours. A pending earlier step blocks later steps until dispatch. A call is dispatched when marked due. Message retries wait two and four minutes. A third failure cancels subsequent pending steps. Run python verify.py --backend for disposable PostgreSQL, Redis and local model checks without the browser.


## Lead administration
Open an existing lead and expand Review inquiry with local AI to see assignment history and record an accepted or rejected analysis. Drafts expire after ten minutes in Redis. The decision preserves structured suggestions without the name field or raw inquiry. It never updates the lead automatically. Admins can archive here. Archive pauses automation and cancels outstanding tasks. Team & audit can restore a lead paused, or disable an account after active leads are reassigned. Disabling revokes its sessions.
The Overview endpoint groups the authorized lead scope in PostgreSQL. Login and webhook request limits use shared 60-second Redis counters, falling back to local process limits when Redis is unavailable.
Team & audit displays up to 50 potential duplicate pairs matched by nonempty name, phone or email. Compare the source, stage, owner and creation date. Keep separate suppresses that pair until either record changes. Archive is reversible and cancels outstanding tasks. Imports still reject duplicate candidates.
Run python verify.py --beat to include two real 30-second scheduling intervals against disposable services. The default suite advances the Beat entry to avoid the wait. Both use simulator delivery only.
Use python verify.py --beat --restore to include a synthetic backup and restore comparison. See [local readiness](docs/LOCAL_READINESS.md) for the scope of the checks and privacy review.

## Multilingual demo
Review inquiry accepts English, Hindi, Marathi and Hinglish. The UI identifies whether a rule or the model selected the intent. Review possible refusals manually and update consent through the existing controls. Qualification does not change consent. Brochure lookup recognizes a limited set of amenity terms across these languages. Results quote the original passage in its source language. Unsupported questions can return no passage even when a related section exists.

## Qualification model selection
This PC uses qwen2.5:1.5b for qualification. For a new local install, run `docker compose exec ollama ollama pull qwen2.5:1.5b`, set `OLLAMA_QUALIFICATION_MODEL=qwen2.5:1.5b` in the ignored .env and restart the API. Leave it empty for single-pass extraction using OLLAMA_CHAT_MODEL. A configured override adds an intent-only call for ambiguous messages. Other tools and RAG keep using the chat model. Both paths require manual review. See [synthetic benchmarks](experiments/PHASE13.md).

## Phase 14 review
A possible decline and a request to stop contact both keep priority normal. Only a contact refusal displays the opt-out warning. These flags guide human review and never update consent. Use the consent and automation controls independently. Qualification is fallible even on synthetic messages.

Run the [Phase 14 evaluation](experiments/PHASE14.md) from the repository root. Run `python verify.py --backend` for local OCR, multilingual retrieval and database tests. Run model evaluation separately on memory-constrained machines.

## Optional Marathi and Hindi OCR on Windows
In the project root, activate the API virtual environment. The extra Tesseract binding supplies offline Devanagari recognition. Setup downloads three checksum-verified language packs to the ignored virtual environment. Run this before starting the ingestion worker or the verification suite in that shell.

```powershell
python -m pip install --only-binary=:all: -r indic-ocr.lock
./experiments/setup_ocr.ps1
python verify.py --backend
```

For persistence set ESTATEPILOT_TESSDATA in the ignored .env to the absolute path of .venv/tessdata and restart the worker. Leave it unset to use the original RapidOCR path. Existing brochures require re-indexing for the new retrieval vocabulary. Review the original pages before relying on extracted content. See [Phase 15 results](experiments/PHASE15.md).

## Phase 16 · Daily work

After upgrading an existing demo, run `python -m alembic upgrade head` before restarting the API and workers. Migration `bfc160000001` carries existing manual follow-up dates into the task list. An existing assistant call with a matching copied date remains a single call.

- In Leads, open Activity to see the timeline or schedule a call or site visit. Choose a project for each visit. The visit and sales stage are independent so a salesperson can record a second visit without losing the current stage.
- In Tasks, use Today, Overdue, Upcoming or History. Today includes tasks due earlier today. The Overview counts open tasks, so one lead can contribute more than one. Dates use the browser's local day. Visit filters use the visit project.
- Manage a task to reschedule, cancel or complete it. A completed call with an outcome also appears in Call history. Visits support feedback and no-shows. Use the original Follow-ups panel for sequence controls. Pausing, archiving, closing or opting out cancels outstanding work. Resuming does not recreate it.
- The manual reminder field controls one reminder. Scheduled calls and visits are independent. The next follow-up in the list and assistant is the earliest open task.
- Pipeline groups leads by stage. Select a name to edit the stage, or use the clock for activities. Search, filters, sorting and paging run on the server. Admin exports include all matching rows up to the existing export limit.
- The timeline combines existing calls, assignments, messages, agent runs and qualification decisions with recorded changes. Stage and task transition history begins with this migration. Earlier transitions cannot be reconstructed.

Use synthetic data and the simulator only. Run `python verify.py --beat --restore` for the isolated regression suite.


## Phase 17 · Workspace redesign

- Responsive navigation across Overview, Tasks, Pipeline, Leads, Projects and Units.
- Global workspace finder (`Ctrl+K`) for leads, projects and units, plus stage shortcut pills and mobile filter/sort controls.

## Phase 18 · Dashboard analytics and reporting

Apply `alembic upgrade head` before starting the API. In **Overview**, open **Analytics** for daily trends and the funnel or **Reports** for monthly totals. Select up to 366 inclusive calendar days in the browser's time zone. Administrators can filter by salesperson and download aggregate CSV or Excel reports. Sales users see their own leads. Inventory follows only the project filter.

- Leads use creation dates, current ownership and current stage. Archived leads are excluded. A direct win counts in the win rate even if it skipped the funnel's outreach or completed visit steps.
- First outreach measures elapsed time to a logged call attempt or simulated send. WhatsApp reply rates count recipients who replied after a simulated send within the period.
- Calls and messages use log dates. Visits and follow-ups use scheduled dates and current outcomes, including activity on older leads. Follow-up completion includes simulated steps and excludes visits and cancellations.
- Inventory history starts at migration c01800000001. A dash before that date means the stock level is unknown. Today's figures reflect changes through the last refresh.

## Phase 19 · Readiness and security hardening

- `GET /api/v1/ready` verifies PostgreSQL and Redis connectivity with bounded timeouts (returns `503` if either is unavailable).
- Rate limiting on `/api/v1/login` and `/api/v1/meta/webhook` is scoped per client IP.
- Responses include `X-Frame-Options: DENY`, `Referrer-Policy`, `Content-Security-Policy`, and `Strict-Transport-Security` outside development.
- Configure `ALLOWED_HOSTS` in `.env` (comma-separated) for non-loopback deployments.
- Note: local `POSTGRES_PORT` in `.env` may differ from the `.env.example` default (`55432`); always match `POSTGRES_PORT` and `DATABASE_URL`. `OLLAMA_QUALIFICATION_MODEL` is optional and defaults to empty (single-pass using `OLLAMA_CHAT_MODEL`).

