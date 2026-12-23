# Delivery checklist

MASTER_SPEC.md sections 4 and 9 define the full scope. Checks below describe specific verified local capabilities.

## Implemented and exercised
- [x] 1 Git baseline, tracked setup, React client, FastAPI health and local Compose services
- [x] 2 PostgreSQL migrations, vector extension, database constraints and synthetic seed
- [x] 3 Login, logout, role checks, lead creation, edits, reassignment, call history and next dates
- [x] 4 Project and unit editing, filtered spreadsheet exports, mapping, validation, duplicate detection and transactional import
- [x] 5 Private inference, schema-based qualification and rules with a synthetic smoke test
- [x] 6 Searchable PDFs, OCR fallback, local embeddings, versioned project retrieval and page citations
- [x] 7 Eight explicit LangGraph operations, recorded proposals, approval, rejection and replay protection
- [x] 8 Sequence editing, local dispatch, consent, quiet hours, simulator, reply and opt-out
- [x] 9 Mocked Meta template transport, signature verification, mapped inbound events and status deduplication
- [x] 10 Role-aware dashboards, filtering, responsive browser checks
- [x] 11 Separate CPU LoRA experiment, frozen encoder comparison, metrics and local adapter
- [x] 12 Initial hardening, redacted request logs, audit entries and regression tests

- [x] 13 Synthetic multilingual qualification, local model comparison and RAG reliability fixtures

- [x] 14 Synthetic evaluation, refusal review, mixed OCR and multilingual scanned page citations

- [x] 15 Multilingual spans, fresh evaluation, native Hindi and Marathi OCR and retrieval

## Open and partially implemented
- [ ] Expand unseen place and duration coverage and test degraded native scans. See experiments/PHASE15.md.
- [x] Collect a new blind synthetic split after the promotion rule fix. Check location false positives and native-script OCR. See experiments/PHASE14.md.
- [x] Freeze new independent multilingual cases for indirect refusals, complaints, callback confusion and ambiguous spans. See experiments/PHASE13.md.
- [x] Expand assignment history and user lifecycle management. No customer PII authorized.
- [x] Review duplicate candidates. Authorized lead archive and paused restore implemented.
- [x] Persist reviewed qualification evidence. Broader extraction measured in experiments/extraction.json.
- [ ] Evaluate authorized brochures and additional OCR languages. Synthetic English and Spanish fixture passed.
- [x] Review multi-step graph needs in docs/LOCAL_READINESS.md. Two real Beat intervals passed. Checkpoints currently cover individual approvals.
- [ ] For future authorized Meta work, provision approved templates and consent mapping, verify provider policies, status ordering and webhook challenge on an authorized account. Real delivery is disabled.
- [x] 16 Daily tasks, follow-up counts, activity history, site visits, pipeline and server-paged lists.
- [x] 17 Redesigned responsive workspace, global finder, stage shortcuts and mobile sorting/filtering.
- [x] 18 Dashboard analytics, inventory history, monthly sales reports and admin CSV and Excel exports.
- [x] 19 Readiness endpoint, per-IP rate limiting, security headers, configurable hosts, minor fixes and doc sync.
- [x] 20 Hash URL routing, paginated/filtered audit log and per-user in-app notifications.
- [x] 21 Production Dockerfiles, Compose topology, GitHub Actions CI, backup scripts and deployment runbook.
- [x] 22 Admin privacy/retention endpoints, archived-lead anonymization, composite scale indexes and 5k-lead synthetic benchmark.
- [x] 23 Draft retention policy (`docs/RETENTION_POLICY.md`), real-brochure OCR evaluation (`experiments/PHASE23.md`), Devanagari ratio gate fix, and `qwen2.5:1.5b` enabled locally.
- [x] 25 Multi-role RBAC, granular permissions, project scopes, forced password change, structured Project -> Site -> Building -> Floor hierarchy, and before/after audit trail.
- [x] 26 Customers, time-bound flat holds with row-level locking, booking approval/rejection/cancellation workflow, and home-loan tracking.
- [x] 27 Attendance tracking with live camera selfie validation, GPS capture, personal history, and admin review queue.
- [x] 28 Admin-only effective-dated salary structures, monthly payroll generation (attendance-prorated or full month), and run finalization.
- [x] 29 Admin/Accounts-only vendor bill repository with SHA-256 duplicate guard, non-blocking PDF text extraction, and verify/archive workflow.
- [x] 30 Consolidated Accounts & Admin operations summary (`GET /api/v1/ops/summary`) with least-privilege role separation and dedicated `Accounts` workspace.
- [ ] Privacy, retention, backup and CI review in docs/LOCAL_READINESS.md. Production retention policy and sustained load tests remain open.
- [x] Expand ML evaluation beyond the 12 synthetic held-out examples.

## Known limitations
A small local model can mislabel fields. A single low-text page can block indexing. Re-enabling a paused lead does not recreate cancelled tasks. Match POSTGRES_PORT to DATABASE_URL in the local .env. Cloud deployment is excluded.
- [x] test(e2e): verify clean migrations and lead-to-follow-up browser workflow
- [x] feat(crm): capture structured demo requirements and richer unit details
- [x] feat(admin): create sales accounts and inspect redacted audit history
- [x] fix(automation): serialize ordered retries and test Celery Beat with isolated Redis
- [x] feat(rag): queue bounded PDF ingestion and preserve the last good version
- [x] test(ml): measure classifier generalization and local extraction accuracy
- [x] feat(crm): track assignment and review history with account and archive controls
- [x] feat(analytics): scope SQL aggregates and share request limits via Redis
- [x] feat(crm): review duplicate candidates without automatic merging
- [x] test(automation): verify sustained Beat dispatch and shared offline delivery contract
- [x] test(recovery): verify pgvector restore and enforce follow-up stop rules
- [x] test(ai): establish multilingual synthetic data and qualification baseline
- [x] feat(ai): ground multilingual qualification and flag contact refusals
- [x] feat(rag): verify multilingual evidence and reject unsupported brochure details
- [x] test(ai): compare local Qwen sizes and isolate multilingual intent classification
- [x] feat(ai): refine uncertain multilingual intent with a separate local qualification model
- [x] test(ai): freeze 56 independent multilingual inquiries and refusal metrics
- [x] test(ocr): exercise mixed PDFs and capture Phase 14 qualification baseline
- [x] feat(ai): distinguish declines from contact refusals and improve Marathi qualification
- [x] test(rag): verify scanned citations across languages and require count evidence
- [x] fix(ai): recognize requests to end promotions and retain independent scores
- [x] test(ai): freeze Phase 15 location and timeline evaluation
- [x] feat(ai): ground additional places and multilingual timeline spans
- [x] feat(ocr): add optional local Marathi and Hindi recognition with pinned packs
- [x] test(ai): freeze separate post-change location and timeline cases
- [x] feat(rag): retrieve Indic scans with original citations and isolate test login windows
