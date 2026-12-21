# EstatePilot AI — Master Implementation Specification

**Product:** EstatePilot AI  
**Purpose:** An AI-assisted real-estate sales operations platform for a company selling residential and commercial properties.  
**Initial operating mode:** Single company, multiple user roles, synthetic prices/inventory/leads, real project brochures as knowledge sources.  
**Deployment target:** Cloud, using containers.  
**LLM approach:** Self-hosted open models through a private inference service (Ollama initially); no hosted LLM API in the primary path.  
**WhatsApp:** Local simulator first, official Meta WhatsApp Cloud API adapter later.  
**Status:** Planning and Phase 1 scaffold.

---

## 1. Product goals

1. Centralize project, unit, inventory, lead, salesperson, call, message and follow-up information.
2. Import the company's separate project spreadsheets into a common data model without silently losing or guessing data.
3. Help salespeople understand a lead, find suitable properties and keep follow-ups organized.
4. Answer questions grounded in the company's brochures and approved project information using RAG with source references.
5. Automate consent-based WhatsApp follow-ups while allowing human review, interruption and handover.
6. Demonstrate practical LLM, RAG, fine-tuning and agentic-AI engineering in an explainable, testable application.

## 2. Non-goals for the first release

- No automated phone calls, call recording or speech transcription. Salespeople call customers manually and log outcomes.
- No payment collection, booking confirmation, legal advice, loan eligibility decisions or automated contract interpretation.
- No autonomous changes to prices, inventory, lead ownership or customer communication policies.
- No multi-company SaaS tenancy in v1.
- No training a foundation model from scratch.
- No use of unofficial WhatsApp Web automation libraries.

## 3. Users and permissions

### Admin
- Manage users, roles, projects, units, inventory, documents and follow-up sequences.
- Import/export spreadsheets and review import errors.
- Configure AI model settings, WhatsApp mode and automation rules.
- View team-wide leads, messages, audit history and analytics.

### Salesperson
- View assigned leads and permitted shared inventory.
- Add/update leads and requirements.
- Log phone calls, site visits, notes and next actions.
- Review AI recommendations and approve/edit eligible messages.
- Pause or stop follow-up for a lead.

### System/service identities
- Background worker executes due tasks.
- WhatsApp webhook handler records inbound messages and delivery events.
- AI agent can only call explicitly allow-listed application tools; all writes are permission checked and audited.

## 4. Core product modules

### 4.1 Authentication and access control
- Login/logout, password hashing, session/JWT strategy chosen during implementation.
- Role-based access control: `admin`, `salesperson`.
- Enforce authorization in the backend; hiding UI controls is not security.
- Audit security-relevant and business-critical changes.

### 4.2 Projects, buildings and inventory
- Project fields: name, property type mix, address/location, description, amenities, brochure/document references, status.
- Unit fields: project, building/tower, unit/flat/shop identifier, configuration, carpet/built-up area with explicit unit, floor, facing if known, price, availability status, commercial/residential type.
- Configurations and fields must support residential flats and commercial shops/offices.
- Inventory statuses: `available`, `on_hold`, `booked`, `sold`, `unlisted`.
- Prices and inventory are explicitly synthetic until verified company data is supplied. Display a demo-data indicator.
- AI must never infer current price or availability from a brochure. Those values come from the structured database and should include `last_verified_at`.

### 4.3 Excel import/export
- Support `.xlsx` and `.csv` initially.
- Map varying project-specific column names to a canonical schema using an explicit mapping preview.
- Validate rows and show accepted/rejected rows with reasons.
- Detect duplicate candidates; do not overwrite records silently.
- Import is transactional or produces a clearly reported partial result with row-level error details.
- Keep original filename, upload time, user and import summary.
- Export filtered inventory/leads only for users with permission.

### 4.4 Lead CRM
- Lead fields: name, phone, email (optional), source, preferred contact channel, consent status and timestamp/source, assigned salesperson, status, priority, notes.
- Requirements: property type, project/location preference, configuration, budget range, area requirement, purchase purpose, desired timeline.
- Lead lifecycle: `new`, `contacted`, `qualified`, `site_visit_scheduled`, `negotiation`, `won`, `lost`, `nurture`.
- Preserve interaction history; do not erase previous call/message events when lead fields change.
- Lead deduplication should flag possible matches for human review rather than automatically merge.

### 4.5 Calls and follow-up tasks
- Salesperson manually logs call outcome: connected, no_answer, call_back_requested, interested, not_interested, wrong_number, site_visit_requested, other.
- Each call log stores actor, time, notes, outcome and optional next-action time.
- Follow-up task fields: lead, channel (`call`, `whatsapp`, `internal`), due time, assigned user, status, sequence step, message reference, completion/cancellation reason.
- A lead response, opt-out, manual pause, lost status or other configured stop condition must cancel or pause future outbound tasks.

### 4.6 Follow-up sequence builder
- Admin can create named sequences with ordered steps, delay from prior step or lead event, channel, template/message prompt, eligibility conditions and stop conditions.
- Example demo sequence: approved welcome WhatsApp → next-day call task → later WhatsApp follow-up → final salesperson task.
- Include working hours/time zone, max attempts, quiet hours, per-lead pause, global kill switch and idempotency.
- Human approval required for the initial message/sequence assignment in v1. Admin may define which later steps can run automatically.
- The system must not message a lead without recorded consent/valid lawful basis and applicable platform permission.

### 4.7 WhatsApp integration
- Define an adapter interface with `SimulatorWhatsAppProvider` and `MetaWhatsAppCloudProvider` implementations.
- Simulator records messages and fake status transitions without sending externally.
- Real adapter uses the official Meta WhatsApp Cloud API, approved message templates where required, and signed/verified webhooks.
- Store provider message IDs, status events, timestamps and failure reasons.
- Handle inbound text and message-status webhooks idempotently.
- Verify webhook authenticity; rate-limit and validate inbound events.
- Never expose access tokens or webhook secrets to the browser or logs.
- Follow current Meta opt-in, template, messaging-window, quality and commerce policies before enabling production sends.

### 4.8 Document knowledge base and RAG
- Admin uploads brochures and approved documents (PDF initially).
- Store document metadata: project, version, source filename, upload user, status, checksum and ingestion status.
- Pipeline: extract text → detect poor/empty extraction → clean → chunk → embed locally → store chunk text, page metadata and vectors in PostgreSQL/pgvector.
- Retrieval should filter by project/document access, use similarity search, optionally rerank, and return source/page citations.
- Answers must indicate when the documents do not contain the answer. Do not invent prices, stock, possession dates or legal commitments.
- Include a manual review path for image-only/scanned brochure pages when text extraction is inadequate. Initial uploaded brochures may need OCR or manually verified text extraction; do not silently create empty embeddings.
- Add a small curated question set and retrieval/answer evaluation.

### 4.9 LLM layer
- Local model service via Ollama initially.
- Keep a provider abstraction (`LLMProvider`, `EmbeddingProvider`) so models/runtimes can be swapped without rewriting business logic.
- Configuration by environment: base URL, model name, embedding model name, timeout, context settings.
- Use structured outputs/schema validation for lead extraction and tool arguments.
- Add timeouts, bounded retries, request IDs, token/latency logging where available, output validation and graceful failure paths.
- Never send more personal data to the model than needed. Avoid putting secrets or full customer contact details into prompts.
- Cloud deployment means self-hosting the model service on infrastructure with adequate CPU/GPU/RAM. The Ollama endpoint stays private; it is never publicly exposed. Cloud GPU/CPU sizing and cost must be validated before production.

### 4.10 AI lead qualification
- Extract fields from free text into a validated schema: property type, configuration, location, budget, timeline, intent and confidence.
- Keep source message and extraction result for review.
- Classification categories: property inquiry, pricing inquiry, site-visit request, complaint, follow-up request, other.
- Priority should be rules-based and explainable in v1; the model may suggest but not silently decide.

### 4.11 Agentic Sales Assistant (LangGraph)
- Start with a bounded workflow, not an unrestricted autonomous agent.
- Tools: `search_properties`, `get_project_details`, `get_unit_availability`, `get_lead_summary`, `qualify_lead`, `create_followup_task`, `draft_whatsapp_message`.
- Read-only tools can be used automatically. Write tools require role checks; sending a message or modifying important lead data requires approval/explicit policy.
- Use durable checkpoints for pause/resume and human approval where appropriate.
- Record agent run input summary, tool calls, outputs, approval decisions, errors and final result (redact personal data).
- The agent must not fabricate inventory or commit a property to a customer.

### 4.12 Fine-tuning experiment
- Separate experimental module, not a dependency for the main product.
- Task: classify/structure real-estate lead messages.
- Build a small synthetic, reviewed dataset with train/validation/test split and label definitions.
- Establish a baseline with prompting or a small pretrained classifier.
- Evaluate before/after fine-tuning with accuracy, per-class precision/recall/F1 and a confusion matrix.
- Use a small compatible open model and LoRA/QLoRA only if hardware/runtime supports it; document compute limitations and reproducibility.
- Do not claim a model was fine-tuned unless weights/adapters were actually trained and evaluated.

### 4.13 Dashboard and analytics
- Overview: leads by stage, new leads, overdue follow-ups, today's calls, site visits, available inventory, response metrics.
- Filters by project, date range, salesperson and lead status.
- Distinguish demo data from verified company data.
- Avoid presenting AI-generated estimates as actual company performance.

## 5. Technical architecture

### Frontend
- React + Vite + TypeScript.
- Tailwind CSS or a consistent component system.
- React Router, TanStack Query, React Hook Form and Zod (confirm versions at implementation time).
- Role-aware navigation and accessible forms/tables.

### Backend
- Python + FastAPI.
- Pydantic schemas, SQLAlchemy 2.x, Alembic migrations.
- PostgreSQL with pgvector extension.
- Redis + Celery for scheduled/background jobs.
- LangGraph for bounded agent orchestration.
- Ollama for local self-hosted model/embedding inference.

### Runtime topology
- `web`: static frontend served through a web host/CDN or reverse proxy.
- `api`: FastAPI application.
- `worker`: Celery worker for scheduled and asynchronous work.
- `scheduler`: Celery Beat or an equivalent single scheduler process (avoid duplicate schedulers).
- `postgres`: persistent database volume with pgvector.
- `redis`: broker/cache; do not use as the durable source of business truth.
- `ollama`: separate private model service with persistent model volume; provision cloud CPU/GPU separately.
- Cloud secrets must use the hosting platform's secret manager, not committed `.env` files.

## 6. Initial repository structure

```text
estatepilot-ai/
  apps/
    api/                 # FastAPI backend
    web/                 # React + Vite frontend
  docs/
    ARCHITECTURE.md
    PHASE_1.md
    decisions/
  sample_data/           # synthetic data only
  infra/                 # deployment and infrastructure files
  .env.example
  .gitignore
  docker-compose.yml
  AGENTS.md
  MASTER_SPEC.md
  README.md
```

## 7. Core data model (initial)

- `users`
- `projects`
- `buildings`
- `units`
- `leads`
- `lead_requirements`
- `lead_assignments`
- `interactions`
- `followup_sequences`
- `followup_sequence_steps`
- `followup_tasks`
- `whatsapp_messages`
- `whatsapp_webhook_events`
- `documents`
- `document_chunks`
- `agent_runs`
- `agent_tool_events`
- `notifications`
- `audit_logs`
- `import_jobs`

Use UUID primary keys, UTC timestamps, explicit currency/area units, created/updated timestamps, and soft deletion only where justified. Add indexes for common filters and foreign keys. Avoid storing redundant derived fields without a clear reason.

## 8. Non-functional requirements

- Security: role checks server-side, hashed passwords, secret management, input validation, safe file uploads, webhook verification, rate limiting and audit logs.
- Privacy: collect only required customer data; record consent and opt-out; restrict access; redact PII from LLM traces; provide retention/deletion procedures.
- Reliability: background jobs must be idempotent; retries bounded; failed jobs visible; scheduled messages re-check stop conditions immediately before send.
- Observability: structured logs with request/correlation IDs, health/readiness endpoints, worker status and error monitoring.
- Performance: paginate lists, index filter fields, cap upload size, limit document extraction and LLM concurrency.
- Quality: unit tests, API integration tests, end-to-end tests for lead→follow-up flow, RAG evaluation and agent tool tests.
- Accessibility: keyboard navigation, readable contrast, labeled controls and responsive layouts.

## 9. Development phases and acceptance criteria

### Phase 1 — Foundation (current)
- Repository scaffold and architecture documented.
- Environment variables documented; no secrets committed.
- PostgreSQL/pgvector, Redis and Ollama local services described in Compose.
- FastAPI app starts and `/api/v1/health` responds.
- Basic API test passes.
- React app scaffold instructions provided.
- No business features or AI features falsely marked as implemented.

### Phase 2 — Database and synthetic data
- SQLAlchemy models and Alembic migrations.
- Seed projects/units/leads/users, visibly marked synthetic.
- Database constraints and indexes.

### Phase 3 — Authentication and CRM
- Admin/salesperson roles, lead CRUD, assignments, interactions and call logging.

### Phase 4 — Inventory and Excel
- Project/unit CRUD, import mapping preview, row validation, duplicate report, export.

### Phase 5 — Local LLM foundation
- Ollama connectivity and model smoke test.
- Provider abstractions, structured lead extraction and evaluation baseline.

### Phase 6 — RAG
- PDF ingestion, OCR/manual fallback, chunk metadata, local embeddings, pgvector retrieval, cited answers and evaluation.

### Phase 7 — Agentic assistant
- LangGraph workflow, bounded tools, checkpointing, human approval and traces.

### Phase 8 — Follow-up automation
- Sequence builder, task scheduler, simulator, inbound response handling, pause/stop rules.

### Phase 9 — WhatsApp Cloud API
- Meta app/WABA setup, credentials, approved templates, webhook verification, send/status/inbound flow, end-to-end tests.

### Phase 10 — Frontend completion and analytics
- Polished admin and salesperson workspaces, dashboards, responsive experience.

### Phase 11 — Fine-tuning experiment
- Dataset card, baseline, training configuration, adapter/model artifact and before/after metrics.

### Phase 12 — Hardening and cloud deployment
- CI, security review, backups, migrations, monitoring, load checks and deployment runbook.

## 10. Definition of done

The project is complete only when the implemented features have tests and a demonstrable end-to-end flow. A UI mockup, generated code, simulated WhatsApp send, prompt-only classifier or untested RAG pipeline must not be represented as production integration, fine-tuning or functioning automation.

## 11. Key decisions and trade-offs

1. **Local LLM + cloud app:** use Ollama locally for development; in cloud, deploy a private inference service on adequate CPU/GPU compute. The inference service is separated from API/worker containers. If budget or hardware is insufficient, cloud deployment may initially use the simulator and non-AI modules, or a self-hosted small CPU model with measured latency.
2. **WhatsApp:** simulation first; official Meta Cloud API second. No unofficial browser automation.
3. **Inventory truth:** database is source of truth for prices and availability; brochures are descriptive knowledge only.
4. **Agent autonomy:** read-only actions can run within policy; external sends and consequential writes require approval in v1.
5. **Synthetic data:** prices, availability, leads and performance metrics remain clearly labeled demo data until verified company data is authorized.

## 12. References

- Ollama Docker deployment: https://docs.ollama.com/docker
- Ollama documentation: https://docs.ollama.com/
- LangGraph overview: https://docs.langchain.com/oss/python/langgraph/overview
- LangGraph persistence: https://docs.langchain.com/oss/python/langgraph/persistence
- FastAPI container deployment: https://fastapi.tiangolo.com/deployment/docker/
- pgvector: https://github.com/pgvector/pgvector
- Meta WhatsApp Business Platform: https://developers.facebook.com/documentation/business-messaging/whatsapp/overview

Check current official docs and platform requirements again before pinning dependencies or enabling production WhatsApp sends.
