# EstatePilot AI — Data Retention & Privacy Policy (Draft)

> [!IMPORTANT]
> **Status:** Draft proposed by engineering after Phase 22 — **pending owner and legal review** before processing real customer records or enabling any automated purge (`auto_purge_enabled` remains `false`).

## 1. Guiding Principles

1. **Data minimization:** Collect only what is required to respond to a property inquiry and complete a lawful real-estate transaction.
2. **Consent first:** Never initiate outbound WhatsApp messages without recorded opt-in consent. Honor `STOP` / opt-out requests permanently and immediately.
3. **Human-gated erasure:** No automatic background deletion of business records is enabled. Retention purges run only on explicit administrator action with a dry-run preview.
4. **Preserve aggregate truth without PII:** Anonymizing an archived lead scrubs identifying fields and message text while keeping non-identifying stage/date/project rows so historical funnel analytics remain accurate.

## 2. Proposed Retention Schedule

| Data Category | Table / Store | Proposed Retention | Action at Expiry | Rationale |
|---|---|---|---|---|
| **Login session digests** | `sessions` | **8 hours** (active TTL) | Hard delete via `POST /api/v1/privacy/purge` (also pruned on login) | Ephemeral auth state; zero business value after expiry. |
| **Read in-app notifications** | `notifications` | **90 days** after `read_at` | Hard delete via `POST /api/v1/privacy/purge` | Operational alerts; unread items remain until dismissed. |
| **Active leads & deals** | `leads`, `interactions`, `followup_tasks` | While active + **24 months** after last interaction | Archive (stops all automation & hides from daily views) | Supports active sales cycles, repeat inquiries, and customer follow-up. |
| **Archived (non-converted) leads** | `leads` (`archived=true`) | **12 months** after archive date *(or immediately on erasure request)* | Anonymize PII via `POST /api/v1/privacy/leads/{id}/anonymize` | Balances follow-up disputes with privacy minimization (India DPDP Act alignment). |
| **Won / transacted leads** | `leads` (`stage='won'`) | **7 years** (84 months) | Archive after handover; anonymize only after statutory period | Aligns with typical financial, tax, and real-estate regulatory record-keeping. |
| **WhatsApp messages & webhook logs** | `messages`, `webhook_events` | Follows parent lead; redact body on anonymization | Redact `messages.body` to `[redacted]` and delete `contact_links` | Preserves delivery/idempotency audit trail without retaining personal text. |
| **Audit logs** | `audit_logs` | **3 years** (36 months) | Archive offline; do not delete from live table automatically | Security, RBAC, and compliance accountability. Stores record IDs/actions, not raw PII. |
| **Uploaded brochures (PDFs)** | `documents`, `document_chunks` | While project is active + **3 years** after project closure | Superseded versions kept for citation traceability; purge only when retired | Non-personal project reference material; historical citations must stay auditable. |
| **Redis drafts & rate limits** | Redis | **10 minutes** (drafts) / **60 seconds** (rate limits) | Automatic TTL expiry | Ephemeral cache only; never source of truth. |
| **Database backups** | Off-host `pg_dump` archives | **30 daily**, **12 monthly** | Rotate/delete expired backups; document erasure requests for re-application on restore | Ensures recovery point objective while bounding backup retention. |

## 3. Data Subject Requests (Access / Erasure / Opt-Out)

- **Opt-out / Do Not Contact:** Available immediately in lead follow-up controls and triggered automatically by inbound `STOP` / `unsubscribe` simulator/webhook replies. Sets `opted_out=true`, clears `consent_at`, pauses lead, and cancels pending tasks.
- **Erasure ("Right to be Forgotten"):**
  1. Confirm the lead has no active legal hold or open booking obligation.
  2. Archive the lead (`Team & audit` → Archive).
  3. Trigger `POST /api/v1/privacy/leads/{id}/anonymize` (or **Anonymize PII** in `Team & audit`).
  4. Verify `audit_logs` recorded `action="anonymize"` and `contact_links` / `notifications` were removed.
  5. Note: if a backup created *prior* to anonymization is ever restored, re-run anonymization for recorded IDs before re-enabling access.

## 4. Open Decisions for Legal / Business Owner

1. Confirm whether **12 months** is acceptable for archived non-converted leads (vs. 6 or 24 months).
2. Confirm statutory retention window for **won** leads and booking/agreement records in your operating state (e.g. Maharashtra RERA / GST obligations).
3. Confirm backup storage encryption, access control list, and automated rotation tooling on the chosen cloud host.
4. Confirm whether any uploaded brochures contain third-party personal phone numbers or consultant details that should be excluded from public RAG excerpts.
