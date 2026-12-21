# Delivery checklist
See MASTER_SPEC.md sections 4 and 9 for acceptance criteria.
- [x] Capture original tree and review architecture
- [x] 1 Foundation, API, React, infrastructure checks
- [x] 2 PostgreSQL, pgvector, migrations, demo users, inventory and leads
- [ ] 3 Sessions, permissions, CRM, assignment, interactions, call outcomes
- [ ] 4 Inventory management, Excel/CSV mapping, validation, duplicate review and export
- [ ] 5 Private Ollama providers, qualification, rules and evaluation
- [ ] 6 PDF ingestion, OCR, indexing, retrieval, citations and evaluation
- [ ] 7 LangGraph tools, approvals, checkpoints and audit
- [ ] 8 Sequence UI, Celery scheduling, simulator, consent and stop rules
- [ ] 9 Meta adapter, webhook verification and status tests without real sends
- [ ] 10 Responsive workspaces, analytics and critical workflow tests
- [ ] 11 Synthetic classification baseline and LoRA experiment
- [ ] 12 Local hardening, security and integration review. Deployment excluded.

Resolved with port 55432 — issue on this PC — PostgreSQL already occupies 5432.
- [x] feat(crm): enforce session roles and scope lead and call APIs
- [x] feat(inventory): add project and unit APIs with admin writes
- [x] feat(web): connect CRM, call history and inventory workspace
- [x] feat(import): validate and preview admin Excel and CSV transfers
- [x] feat(ai): add private Ollama providers and review-only lead qualification
- [x] feat(rag): index versioned PDFs and cite project-scoped pgvector results
- [x] feat(agent): route eight bounded LangGraph tools with durable approvals
- [x] feat(automation): add consent-gated simulator, sequences and Celery dispatch
- [x] feat(whatsapp): add isolated Meta transport and signed webhook handling
- [x] feat(analytics): add role-scoped overview and pipeline metrics
- [x] feat(ml): compare CPU LoRA and frozen BERT on synthetic inquiries
- [x] feat(rag): recover scanned pages with time-limited local OCR
- [x] fix(api): audit local writes and cancel outstanding tasks on lead closure
