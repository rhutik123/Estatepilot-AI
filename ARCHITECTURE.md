# Implementation map
See [design and trust boundaries](docs/ARCHITECTURE.md). The host FastAPI application in apps/api/src/estatepilot exposes liveness. Compose defines three loopback services. Business modules remain planned.
React and Tailwind run under Vite on loopback 5173. The /api proxy routes to FastAPI on 8000. Browser code has no service credentials.
SQLAlchemy and psycopg use request-scoped sessions. Alembic owns schema changes and enables vector. Demo seeding uses Argon2 hashes, UUIDs, UTC timestamps, whole INR and square feet. No verified inventory is seeded.
Phase 3 auth.py and crm.py use hashed eight-hour cookie sessions, user-scoped SQL and X-EstatePilot header on writes.
Phase 4 inventory.py enforces admin writes and unique building units.
Web Workspace.tsx and Editor.tsx share API forms for CRM and inventory.
Phase 4 sheets.py and Transfer.tsx implement transactional demo transfers with import_jobs audit.
Phase 5 inference.py and qualification.py use local httpx transport, constrained JSON and grounded field checks with Qualification.tsx.
Phase 6 knowledge.py, document migration and Knowledge.tsx provide synchronous PDF indexing, reviewed scan fallback and extractive Ollama passage selection.
Phase 7 agent.py and Agent.tsx use explicit tool choice and PostgreSQL approval records, no autonomous sends.
Phase 8 automation.py worker.py and Automation.tsx implement per-version approvals, cumulative delays, retries, pause and stop.
Phase 9 meta.py and webhook migration cover mock template submission and signed, idempotent status and inbound processing for mapped senders.
Phase 10 Dashboard.tsx and metrics.ts compute filtered lead statistics on scoped demo records.
Phase 11 experiments/train.py trained a separate classifier.
OCR child process uses PDFium and RapidOCR.
Phase 12 guard.py adds rate, body and host limits, structured logs and audit events.
