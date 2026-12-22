# EstatePilot AI implementation

[Trust boundaries and intended topology](docs/ARCHITECTURE.md) · [Product scope](MASTER_SPEC.md) · [Local operation](README.md)

## Request path
React, TypeScript and Tailwind live in apps/web. Vite proxies /api to loopback FastAPI. Workspace loads the authorized demo dataset in pages and filters it in memory. Dashboard fetches SQL aggregates from analytics.py using the same role scope, local calendar boundaries and won divided by total leads. The editable lists still load all demo pages.

Under apps/api/src/estatepilot, main.py mounts feature routers. guard.py handles bounded requests, shared Redis fixed-window limits with a process-local fallback, request IDs, validation redaction and selected ORM audit events. auth.py uses Argon2 and an opaque eight-hour HttpOnly, SameSite Strict cookie. PostgreSQL stores the token digest. Writes require X-EstatePilot set to 1, except the signature-verified Meta route. The API uses loopback host checks. Disable default Uvicorn access logs to avoid query logging.

## Persistence
SQLAlchemy sessions per request use psycopg and PostgreSQL 17 on 55432. Alembic owns schema changes. UUIDs and timezone-aware timestamps identify records. Prices are whole INR and areas are square feet. All inventory, CRM records and metrics are demo only. crm.py scopes reads and writes by ownership. inventory.py restricts changes to admins. sheets.py maps uploaded data, validates again on confirmation and atomically inserts accepted batches with file metadata. No automatic merges or destructive CRUD endpoints.

## Local AI
inference.py exposes LLMProvider and EmbeddingProvider. Ollama is loopback-only. qualification.py constrains model results to a schema and exact text spans, then applies explicit scoring. Human review is required. knowledge.py stores versioned PDFs, chunks and 384-dimensional vectors in PostgreSQL. Sparse pages trigger ocr.py in a timed child process. Cosine search filters by project, model and latest filename version. Ollama selects an excerpt from the candidates. The application attaches filename, version and page. Text filtering for commercial terms is heuristic. Never use retrieval to verify price or availability.

agent.py uses a one-operation LangGraph. A user selects a bounded tool. Read operations run directly. Stage changes and call tasks persist as pending AgentRun rows. Decisions lock and recheck actor, lead access and lead timestamp. Run history excludes prompt bodies. Drafts cannot send. Experiments under experiments/ are independent of inference.

## Automation
automation.py persists plans, tasks and simulator history. Consent and sequence approval are explicit. Dispatch locks leads and tasks and rechecks stop conditions. A plan version can be assigned once to each lead. Celery Beat queues a sweep every 30 seconds. Redis is transport only. The worker invokes SimulatorWhatsAppProvider exclusively and defaults off. meta.py contains separate, disconnected template transport and webhook logic. ContactLink maps sender digests to leads. No real contacts are provisioned. See TASKS.md for gaps.
Phase 12 verify.py passed on disposable PostgreSQL with 16 backend, 2 Node, 3 Edge, schema check and web build.
Preferences migration, CRM and inventory forms, import validation and agent search support budget ranges and structured fields.
Admins create additional salespeople through Team.tsx. Recent audit events include actor, entity, action, record ID and timestamp. Bulk updates and worker events do not all generate individual actor records. Optional demo contact fields are stored as entered. Keep real customer data out of this environment.
Team.tsx and auth.py support admin-only sales account creation and audit review.
Scheduler workers skip locked leads, refresh eligibility and due time under lock, then commit one step per transaction. SQL checks earlier pending step indexes. A failed attempt rolls back its simulator writes in a savepoint.
PDF jobs use a separate estatepilot.documents queue. Beat triggers a single queued-document claim every ten seconds. PostgreSQL locks prevent concurrent processing. A stale processing state is reclaimable after 45 minutes. A child process limits extraction to 120 seconds and the worker replaces chunks atomically. This provides process isolation without an OS sandbox.
Assignment history records every ORM ownership change, including imports. Migration backfills the current owner only. Qualification drafts use Redis keys scoped to actor and lead. Reviewed snapshots live in PostgreSQL. Archived leads are excluded from ordinary access, automation and lead exports.

Duplicate review is admin-only. PostgreSQL joins nonarchived records with case-insensitive, trimmed equal identifiers. Reviewed pairs are stored by ID, actor and time. Review never merges records.
Both transports implement Provider.send with a Delivery envelope. The scheduler only constructs simulator deliveries, which omit recipient and template. The disconnected Meta adapter rejects incomplete envelopes and requires an approved template and recipient. Only mock transport is permitted in development.

## Phase 13 qualification
language.py applies Unicode normalization, contact masking, intent precedence and exact source spans to local model output. Multiple conflicting recognized candidates for a single slot leave it unset. Common place names have explicit matching and other locations can come from model spans. Refusal flags are advisory. The UI displays the decision source. Saving evidence never changes consent or automatically updates the lead.
retrieval.py normalizes common English, Marathi, Hindi and Hinglish amenity terms for local All-MiniLM search. Candidate passages must pass topic, restricted-claim and instruction checks before Ollama selection. This conservative vocabulary can reject valid paraphrases. It cannot guarantee detection of all unsafe content.

The API and LangGraph qualification tool share qualification_provider. A nonempty OLLAMA_QUALIFICATION_MODEL selects that tag for extraction and enables intent.py when the language rules are inconclusive. Both passes use masked input and local schema-constrained generation. Failures follow existing inference error handling. The final intent goes through the same safeguards. A model-only visit prediction earns no visit priority point. Budget and timeline points are independent.

## Phase 14
language.py prioritizes explicit contact refusals, then possible declines, then ordered intent cues. Both refusal outcomes bypass the optional second classification call and suppress priority points. They remain distinct in the review response and UI. The primary extraction call still requires working local inference. No WhatsApp routing or consent data changes are involved.

OCR stays in the existing bounded RapidOCR child process. Mixed searchable and raster pages retain their PDF page numbers. Retrieval maps library vocabulary to English and requires an adjacent numeric quantity for how-many evidence. This conservative check may miss spelled-out quantities or complex wording. No new model, package, migration or external service is required.

## Frontend hybrid note (React + Vue 3)
- `apps/web` remains primarily React 19 + Vite 8 + TypeScript, with `@vitejs/plugin-vue` registered alongside `@vitejs/plugin-react` and `@tailwindcss/vite`.
- `src/vue/Reports.vue` (and `src/vue/TrendChart.vue`) implement the Analytics & Reports view using the existing FastAPI `/api/v1/reports/sales` and `/api/v1/reports/sales/export` endpoints, `api.ts`, `metrics.ts`, and `reports.css`.
- `src/ReportsBridge.tsx` mounts the Vue app inside an empty React-free `<div ref={hostRef} data-vue-island="reports" />`, mirrors props into a `reactive()` object for in-place updates, and unmounts cleanly on cleanup.

## Phase 16–19 updates
- `workspace.py` serves paginated, filtered, sorted leads, projects, units, tasks (calls, visits, reminders, WhatsApp simulator steps) and combined lead activity timelines. `lead_activity` stores immutable stage and task transitions starting at migration `bfc160000001`.
- `reports.py` computes aggregate sales reports, funnels, outreach response times, visit conversion, simulator reply rates and `inventory_changes` history starting at migration `c01800000001`. Admin exports produce CSV and XLSX files.
- `main.py` exposes `GET /api/v1/ready` for PostgreSQL and Redis readiness checks and loads `TrustedHostMiddleware` hosts from `ALLOWED_HOSTS`.
- `guard.py` applies per-client-IP fixed-window limits for login and webhook routes plus `X-Frame-Options`, `Referrer-Policy`, `Content-Security-Policy` and non-development HSTS headers.
- `analytics.py` enforces `403` when non-admin users filter by another salesperson's ID, matching `reports.py`.

## Phase 15
The qualification layer keeps source-language date spans and recognized place names. A previously unknown model location needs a location cue or standalone input. Conflicting recognized places and multiple matching timelines return null. Relative dates remain text. The system never schedules an action from these fields.

The optional Tesseract pass loads local Marathi, Hindi and English packs inside the existing time-limited OCR subprocess. For detected Devanagari it accepts pages with mean recognition confidence of at least 75. Lower scores trigger the existing insufficient-text review path. Other pages continue through RapidOCR. If the configured packs are missing or incomplete, extraction fails for review. Tesseract confidence is a heuristic.

For Devanagari passages the retriever normalizes selected terms for local embedding and passage selection. Original text remains in PostgreSQL for evidence checks and verbatim citation. Existing vectors are unchanged until re-indexing. This is a vocabulary mapping with limited coverage.
