# EstatePilot progress

## Phase 30 — Accounts Workspace & Consolidated Admin Operations Dashboard

- Added `apps/api/src/estatepilot/ops_summary.py` (`GET /api/v1/ops/summary`) enforcing strict least-privilege separation: `403` for plain salespeople, finance/bookings/holds/loans/bills metrics for `accounts` users, and `admin_only` HR attendance & payroll metrics returned only to `admin`.
- Added `apps/web/src/AccountsWorkspace.tsx` (operations summary strip, bookings/loans breakdown, bills summary, admin-only private section, and embedded `Bills` tab) and wired the role-gated **Accounts** sidebar link (`#/accounts`) into `Workspace.tsx`.
- Added `apps/api/tests/test_phase30.py` verifying least-privilege access across salesperson, `accounts`, and `admin` roles.
- Verified: `ruff check .` passed, Node tests 3/3 passed, `tsc --noEmit && vite build` passed (1.66s), `verify.py --backend --restore` passed (`141 passed, 1 skipped`, disposable restore verified at `f02900000001`), and isolated Playwright E2E passed (`5 passed` in 21.5s).

## Phase 29 — Bill Document Repository (Non-blocking OCR, Admin/Accounts-only)

- Added `bill_documents` table in `apps/api/src/estatepilot/models.py` and `migrations/versions/f02900000001_bills.py` (dev DB backed up to `pre_phase29_backup.dump`, migrated, `alembic check` clean).
- Added `apps/api/src/estatepilot/bills.py` under `/api/v1/bills` (Admin or `accounts` role only; validates PDF/JPEG/PNG/WebP magic bytes and 5 MB cap, SHA-256 duplicate rejection, non-blocking PDF text extraction, inline file serving, verify/archive workflow, and audit trail).
- Added `apps/web/src/Bills.tsx` and mounted it as **Bills & invoices** inside `Settings.tsx`.
- Added `apps/api/tests/test_phase29.py` covering plain salesperson `403`, invalid file `422`, upload + non-blocking OCR, duplicate checksum `409`, and `accounts`-role download + verify.
- Verified: `ruff check .` passed, Node tests 3/3 passed, `tsc --noEmit && vite build` passed (1.73s), and `verify.py --backend --restore` passed (`140 passed, 1 skipped`, disposable restore verified at `f02900000001`).

## Phase 28 — Effective-dated Payroll (Admin-only)

- Added `salary_structures`, `payroll_runs`, and `payroll_slips` tables in `apps/api/src/estatepilot/models.py` and `migrations/versions/f02800000001_payroll.py` (dev DB backed up to `pre_phase28_backup.dump`, migrated, `alembic check` clean).
- Added strictly Admin-only `apps/api/src/estatepilot/payroll.py` under `/api/v1/payroll` (`GET/POST /structures`, `GET/POST /runs`, `GET /runs/{id}`, `POST /runs/{id}/finalize`) preserving effective-dated salary history, prorating from approved attendance days (or `use_full_month`), and recording audit entries.
- Added `apps/web/src/Payroll.tsx` and mounted it as an admin-only **Payroll** tab inside `Settings.tsx`.
- Added `apps/api/tests/test_phase28.py` covering non-admin `403` blocks, effective-date selection, duplicate month guard, and finalize lock.
- Verified: `ruff check .` passed, Node tests 3/3 passed, `tsc --noEmit && vite build` passed (2.01s), and `verify.py --backend --restore` passed (`139 passed, 1 skipped`, disposable restore verified at `f02800000001`).

## Phase 27 — Attendance (Live Camera + GPS + Admin Review)

- Added `attendance_records` table in `apps/api/src/estatepilot/models.py` and `migrations/versions/f02700000001_attendance.py` (dev DB backed up to `pre_phase27_backup.dump`, migrated, `alembic check` clean).
- Added `apps/api/src/estatepilot/attendance.py` under `/api/v1/attendance` covering `POST /mark` (JPEG/PNG/WebP magic-byte & 500 KB selfie validation, GPS bounds, 2-minute duplicate guard, audit logging), `GET /my`, admin-only `GET /admin`, owner/admin `GET /{id}/photo`, and admin `POST /{id}/review`.
- Added `apps/web/src/Attendance.tsx` with live camera capture (`getUserMedia`), GPS capture (`geolocation`), check-in/check-out, personal history with photo preview modal, and admin review tab; wired `#/attendance` into `Workspace.tsx`.
- Added `apps/api/tests/test_phase27.py`.
- Verified: `ruff check .` passed, Node tests 3/3 passed, `tsc --noEmit && vite build` passed (2.13s), `verify.py --backend --restore` passed (`138 passed, 1 skipped`, disposable restore verified at `f02700000001`), and isolated Playwright E2E passed (`5 passed` in 27.3s).

## Phase 26 — Customers, Flat Holds, Bookings & Loans

- Added `customers`, `flat_holds`, `bookings`, and `loan_records` tables in `apps/api/src/estatepilot/models.py` and `migrations/versions/f02600000001_bookings_loans.py` (dev DB backed up to `pre_phase26_backup.dump`, migrated, `alembic check` clean).
- Added `apps/api/src/estatepilot/bookings.py` under `/api/v1/bookings` covering customer CRUD (with idempotent lead conversion), flat holds with row-level locking (`with_for_update`), double-hold/booking conflict protection, release with reason, admin overdue expiry sweep, booking approval/rejection/cancellation workflow, home-loan status tracking, project scoping, and audit logging.
- Added `apps/web/src/Bookings.tsx` (Bookings, Flat holds, Customers, Loans tabs) and wired **Bookings** into `Workspace.tsx` sidebar and hash routing (`#/bookings`).
- Added `apps/api/tests/test_phase26.py` covering full hold-to-booking-to-loan lifecycle, admin-only approvals, cancellation recovery, hold release/expiry sweep, and project scope isolation.
- Verified: `ruff check .` passed, Node tests 3/3 passed, `tsc --noEmit && vite build` passed (1.73s), `verify.py --backend --restore` passed (`137 passed, 1 skipped`, disposable restore verified at `f02600000001`), and isolated Playwright E2E passed (`5 passed` in 24.7s).

## Phase 25 — Multi-Role RBAC, Project Separation & Hierarchy

- Added `user_roles`, `user_permissions`, `user_project_scopes`, `sites`, `buildings`, `floors`, `User.must_change_password`, `Project.status`, unit hierarchy/hold/price columns and expanded status constraint (`booking_pending_approval`, `blocked`), and `Audit.{before_data,after_data,reason}` in `apps/api/src/estatepilot/models.py` and `migrations/versions/f02500000001_rbac_hierarchy.py` (dev DB backed up to `pre_phase25_backup.dump`, migrated, `alembic check` clean).
- Added `apps/api/src/estatepilot/rbac.py` (`/api/v1/rbac/me`, `/api/v1/rbac/change-password`, `GET/PUT /api/v1/rbac/users/{user_id}` with before/after audit) and `apps/api/src/estatepilot/hierarchy.py` (`/api/v1/hierarchy/projects/{project_id}`, `/sites`, `/buildings`, `/floors`, `PATCH /projects/{id}/status`, `POST /units/{id}/override-status`).
- Added Sales/Admin/Accounts portal tabs on login (`main.tsx`), per-account **Roles & access** editor in `Settings.tsx`, forced password-change modal in `Workspace.tsx`, and **Sites, buildings & floors** hierarchy view + admin creation forms in `Properties.tsx`.
- Added `apps/api/tests/test_phase25.py`.
- Verified: `ruff check .` passed, Node tests 3/3 passed, `tsc --noEmit && vite build` passed (2.37s), `verify.py --backend --restore` passed (`135 passed, 1 skipped`, disposable restore verified at `f02500000001`), and isolated Playwright E2E passed (`5 passed` in 25.1s).

## Visual redesign reset (visually verified at 1920×1080 and 390×844)

- Rebuilt design system tokens in `apps/web/src/redesign.css` with a warm-neutral canvas (`#f8f7f4`), white surfaces, hairline warm borders (`#e6e3dc`), charcoal ink, and restrained deep-emerald accent (`#0b6b58`).
- Expanded desktop content grid (`max-width: 1560px`) with `align-items: start` on multi-column grids so short panels keep natural height.
- Fixed legacy `nav` CSS bleed that painted the light sidebar dark and stretched Settings sub-navigation.
- Redesigned **Home** (`Dashboard.tsx`) with a compact 4-metric bar (`Overdue follow-ups`, `Due today`, `New inquiries`, `Active leads`) and natural-height 2-column queues (`Today’s follow-ups & overdue`, `Upcoming tasks`, `New inquiries`, admin `Team performance`).
- Redesigned **Properties** (`Properties.tsx`) with a full-width 3-column/2-column/1-column card grid, architectural SVG cover banners, and real backend-derived category, availability, configuration, and starting-price stats (removed repeated per-card `Demo data` badges).
- Fixed double search-input borders and `LeadDetails.tsx` budget/next-step punctuation.
- Verified `tsc --noEmit && vite build` (1.26s), isolated Playwright E2E (6/6 passed), and visually inspected rendered `1920x1080` and `390x844` screenshots of Home, Leads, Lead Details, Properties, Project Details, Follow-ups, Vue Reports, and Settings.

## Salesperson-first UX rework

- Rethought **Home** (`Dashboard.tsx`) as an actionable "Today's work" queue showing real overdue/due-today follow-ups and new inquiries waiting for first contact, with a compact summary strip instead of decorative KPI cards (plus admin-only team table).
- Rethought **Leads** (`Workspace.tsx`) with clean underline workflow views (`All leads`, `New inquiries`, `Interested`, `Site visits`, `Negotiating`, `Converted`, plus `Board` toggle), clear labelled text actions (`View lead`, `Call`, `Edit`), and secondary admin `Import / Export` tucked into a `More` menu.
- Rebuilt **Lead Details** (`LeadDetails.tsx`) as a customer workspace with inline stage selector, natural-language **Next step** callout, direct `Call / add note` and `Draft WhatsApp message` actions, matching properties, WhatsApp simulator automation, AI lead summary, phone call notes, and schedule/activity timeline.
- Kept sidebar strictly to **Home**, **Leads**, **Properties**, **Follow-ups**, **Reports** (Vue 3 island), and admin-only **Settings**.
- Verified `tsc --noEmit && vite build` (1.28s) and isolated Playwright E2E (5/5 passed in 17.5s across admin/sales, inline stage update, call scheduling, Vue Reports + CSV/XLSX export, and `320/390/768/1280` viewports, zero page errors).

## Complete UI/UX simplification and redesign

- Introduced clean neutral SaaS design system (`apps/web/src/redesign.css`) with restrained deep-teal accent, subtle borders, crisp cards, empty states, and responsive breakpoints.
- Simplified primary navigation (`Workspace.tsx`) to **Dashboard**, **Leads** (List / Board toggle), **Properties** (Projects cards + Units tab + Project details), **Follow-ups**, **Reports** (Vue 3 `ReportsBridge` island), and admin-only **Settings** (`Settings.tsx`). Added collapsible desktop sidebar and mobile slide-out drawer.
- Added full `LeadDetails.tsx` screen combining customer requirements, **AI lead summary**, **Suggested matching properties**, **WhatsApp & follow-up automation** (simulator mode), phone call notes, inline follow-up scheduling, draft WhatsApp reply, and activity timeline.
- Added dedicated `Settings.tsx` workspace (Users & salespeople, Knowledge base, Follow-up automation, WhatsApp settings, AI settings, Audit & privacy).
- Replaced technical salesperson-facing terms with plain labels while preserving all existing FastAPI endpoints, RBAC, and backend logic.
- Verified `npm test` (3/3), `npm run build` (`tsc --noEmit && vite build`), and updated Playwright E2E suite (5/5 passed in 17.0s across admin/sales and `320/390/768/1280` viewports, zero page errors).

## Vue 3 Reports island integration

- Added pinned `vue@3.5.48`, `lucide-vue-next@1.0.0`, `@vitejs/plugin-vue@6.1.2`, and `vue-tsc@3.4.4` to `apps/web`.
- Migrated `Reports` into `apps/web/src/vue/Reports.vue` and `apps/web/src/vue/TrendChart.vue` reusing existing FastAPI endpoints, `api.ts`, `metrics.ts`, and `reports.css`.
- Mounted Vue inside React `Dashboard.tsx` via `apps/web/src/ReportsBridge.tsx` with isolated DOM ownership and reactive in-place prop updates.
- Verified `npm test` (3/3), `npm run build` (`tsc --noEmit && vite build`), and all 9 isolated Playwright E2E tests (including admin/sales analytics, reports, CSV/XLSX downloads, and mobile viewports). Kept `apps/web/src/Reports.tsx` untouched as reference.

## Phase 23 retention policy draft, real-brochure OCR evaluation and qwen2.5:1.5b

- Drafted `docs/RETENTION_POLICY.md` (pending owner/legal approval; no automatic purge enabled).
- Pulled `qwen2.5:1.5b` into local Ollama.
- Evaluated `estatepilot.ocr.recognize()` read-only on three real brochures (19.76–35.95 MB, image-only); raw PDFs and phone numbers excluded from git. Findings and recommended OCR gate fix recorded in `experiments/PHASE23.md`.

## Phase 22 privacy, retention, anonymization and scale benchmark

- Added admin-only `privacy.py` router (`/api/v1/privacy/status`, `/api/v1/privacy/purge` with `dry_run=true` default, and `/api/v1/privacy/leads/{id}/anonymize` for archived leads only with audit logging).
- Added composite indexes in `e02200000001_scale_indexes.py` (`leads`, `followup_tasks`, `audit_logs`, `notifications`) and mirrored them in `models.py`. Dev DB backed up before upgrading.
- Added Privacy & retention controls and archived-lead anonymization button in `Team.tsx`.
- Added `apps/api/tests/test_privacy.py` and `experiments/scale_bench.py` (observed 5k-lead/10k-task results recorded in `experiments/PHASE22.md`).

## Phase 21 deployment packaging, CI and recovery runbook

- Added `infra/Dockerfile.api`, `infra/Dockerfile.web`, `infra/nginx.conf` (redacted access logs, security headers, `/api/` proxy), and `docker-compose.prod.yml` (internal-only network for PostgreSQL, Redis and Ollama; single Beat scheduler).
- Added `.github/workflows/ci.yml` covering Ruff, Alembic check, pytest, Node tests, Vite build, and Compose config validation.
- Added `infra/backup.ps1`, `infra/backup.sh`, and `docs/DEPLOYMENT.md`.

## Phase 20 workspace UX polish and notifications

- Added `notifications` table (`d02000000001_notifications.py`) and `notifications.py` router with idempotent sync for overdue tasks, pending agent approvals and recent inbound replies, plus per-user mark-read / mark-all-read endpoints.
- Added `GET /api/v1/audit/search` with entity/action/text filters and pagination; updated `Team.tsx` accordingly while keeping `GET /api/v1/audit` backward-compatible.
- Added zero-dependency hash routing (`#/overview`, `#/tasks`, `#/pipeline`, `#/leads`, `#/projects`, `#/units`) in `Workspace.tsx` so refresh and browser navigation preserve the active view.
- Added `Notifications.tsx` bell indicator and dialog in the workspace header.

## Phase 19 security hardening, readiness and documentation alignment

- Added `GET /api/v1/ready` checking PostgreSQL and Redis connectivity with bounded timeouts.
- Scoped `/api/v1/login` and `/api/v1/meta/webhook` rate limits per client IP in Redis and in-process fallback.
- Added `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Content-Security-Policy`, and non-development `Strict-Transport-Security` headers.
- Made `ALLOWED_HOSTS` configurable via environment (defaulting to `localhost,127.0.0.1,testserver`).
- Aligned `analytics.py` salesperson cross-owner filter (`403`) with `reports.py`, aligned `Team.tsx` username pattern with `auth.py`, and fixed `<Dashboard>` remounting on workspace refresh.
- Fixed Ruff import/annotation style warnings in `migrations/versions/`.
- Updated `PROGRESS.md`, `ARCHITECTURE.md`, `TASKS.md`, and `README.md` to cover Phases 16–19.

## Phases 16–18 summary

- **Phase 16:** Daily tasks (`today`/`overdue`/`upcoming`/`history`), scheduled calls and site visits, visit feedback/no-shows, lead activity timeline, Kanban pipeline, and server-side search, filtering, sorting and pagination (`bfc160000001_daily_work.py`).
- **Phase 17:** Redesigned responsive frontend, global `Ctrl+K` workspace finder, stage shortcuts, mobile filters and sorting.
- **Phase 18:** Live overview, interactive daily/monthly trends, sales funnel, source/project/salesperson breakdowns, first outreach time, visit conversion, simulator reply rate, `inventory_changes` history (`c01800000001_inventory_history.py`), and admin CSV/XLSX report exports.

## Phase 15 multilingual extraction and scanned retrieval

Latest tested implementation 3aa631a on local main. Use git log -1 --oneline for the current documentation checkpoint. No push. Keep WhatsApp simulated and automation disabled. Use Resume locally in HANDOFF.md and the optional OCR section in README.md. This PC has tesserocr 2.13.0 in the project venv, checksum-verified packs under .venv/tessdata and ESTATEPILOT_TESSDATA in ignored .env. Restart ingestion workers to pick it up. Existing native documents need re-indexing.

Changed API language, OCR, knowledge and retrieval modules, tests and fixtures, experiments/phase14.py and Phase 15 data, setup scripts, verify.py, optional dependency lock and docs. No migrations or training. Exact location and timeline spans improved on 32 development cases. Fresh 16-case transfer at fixed rules got 6/8 locations, 9/12 timelines and 15/16 intents. See experiments/PHASE15.md for commands and caveats.

python verify.py --beat --restore passed 119 Python tests with both native scans, two Node tests, Vite build, three browser tests, sustained Beat and restore. The initial run hit shared login throttling in two CRM tests. Tests now use distinct time windows with an explicit 429 assertion. Production limits are unchanged. Six experiment tests also passed separately including the new split. Ruff, pip check and git diff --check passed.

Next freeze independent cases for unfamiliar locations and written durations before tuning further. Expand OCR fixtures with additional fonts, degraded scans and multi-column layouts. No real brochures or customer data used. OCR accuracy on those inputs is unknown.
