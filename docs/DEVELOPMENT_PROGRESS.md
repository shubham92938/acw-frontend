# Development Progress

_Last updated: 2026-12-04_

## Phase status

| Phase | Scope | Status |
|---|---|---|
| 1. Foundation | Repo, monorepo layout, backend architecture, models, auth, security middleware, docs, tests | ✅ Done |
| 2. Public website | All public pages, enquiry/quote forms wired to API | ✅ Done (content editable from ERP once Settings UI lands) |
| 3. ERP foundation | ERP app shell, auth screens, permission-aware navigation, dashboard | ✅ Done |
| 4. Customers & projects | Enquiry inbox, customers, projects workspace, stages, tasks, handover | ✅ Done (team UI moves to Phase 8 settings) |
| 5. Designs & materials | Design workspace + viewer, catalogue, plans, supply | 🔄 Next (API done) |
| 6. Site operations | DPR, visits, issues, delays, change requests, labour, expenses | ⏳ API done, UI pending |
| 7. Financial | Estimates, invoices, credit notes, payments, ledger, PDFs | ⏳ API done, UI pending |
| 8. Comms & reporting | WhatsApp/email, logs, templates, reports, backup/export | ⏳ API done, UI pending |
| 9. Finalisation | Accessibility/responsive pass, E2E checks, deployment hardening | ⏳ |

## Session 2 (2026-12-04) — ERP foundation, customers & projects

- **Private ERP app** (`private-erp`, port 5174): Vite + React 19, Tailwind 4 theme matching the brand palette, API client with CSRF + one-shot silent refresh + session-expired handling, React Query, URL-synced list state.
- **App shell:** 232px permission-filtered sidebar, header with breadcrumbs (route `handle.crumb` + record labels via `useCrumb`), ⌘K global search (`/search`), notifications popover, Quick Actions, account menu, skip link, mobile drawer + bottom nav.
- **Auth screens:** login (owner Google button only when configured), forgot / reset password with strength meter, accept invitation, session expired; 403 / 404 pages; route-level permission guards (the API still enforces everything).
- **Dashboard** from real `/dashboard` data only: KPIs, active projects table, collections-vs-expenses chart (finance roles), approvals, upcoming visits, website enquiries, overdue / due-soon invoices, activity. Roles without finance see site KPIs and their tasks instead.
- **Enquiries inbox:** status tabs with counts, search/source filter, CSV export, manual enquiry, detail with notes, status/assignee, call/WhatsApp links, duplicate warning, **convert to customer (+ project)** with link-to-existing or confirmed-duplicate flow.
- **Customers:** list (status tabs, sort, CSV), create/edit with live duplicate check, profile with KPIs, projects, ledger statement (CSV/PDF), estimates, communication, documents, archive/restore.
- **Projects:** list (status groups, type/manager filters, overdue highlighting), create/edit form (team, budget for finance roles), workspace with status machine dialog, overview module cards + financial snapshot, **stage tracker** (custom stages, reorder, progress, planned vs actual, completion request with photos → approve/return, history drawer), **work assignment** (staff + labour, milestones, mark done → approval), **handover** (checklist, final inspection, completion), activity log.
- Modules not yet built show an honest “being built” placeholder; their APIs exist.
- **Verification:** `vite build` clean; jsdom render smoke test of every screen against the live API as owner and as site supervisor (no runtime errors); Workflow A exercised end-to-end through the same request bodies the UI sends.

### Fixes in session 2
- `GET /dashboard` returned a stringified Mongoose query for `approvals.completions` (Query + number concatenation) → now a real count; regression assertion added.
- **Data exposure:** customer profile/list and project detail/list returned financials, opening balance and budgets to any role with view access (e.g. site supervisors). Now gated server-side by finance permissions; regression assertions added to Workflow H.
- Multipart uploads: JSON-looking fields (`[`/`{`) are decoded server-side (`decodeJsonFields`) so forms can send arrays alongside files.
- Search results and notifications linked to `/billing/...`; aligned with ERP routes (`/invoices/:id`, `/payments/:id`).

## Session 1 (2026-12-03)

- Inspected all 103 reference screens and the architecture document; recorded mapping and missing-screen designs (`UI_MAPPING.md`).
- **Backend (complete API, 218 endpoints):** auth (cookies, CSRF, rotation, lockout, sessions, invitations, reset, owner Google sign-in), team/roles/permissions, settings & public content, public API + enquiries, CRM, projects (status machine, stages, tasks, activity, handover, public profile), house design workspace (versions, approvals, revision requests, customer approval), materials (catalogue, rate history, plan snapshots, supply/returns, comparison), estimates (versions, conversion), invoices (5 categories, issue/cancel, credit notes, acknowledgement), payments (allocation, advances, void, idempotency), ledger (+ adjustments), expenses, labour/attendance/wages/payments, site ops (DPR, visits, issues, delays, change requests), communications (logs, WhatsApp Cloud API, email, templates, webhook), dashboard, global search, reports (CSV/PDF), PDFs (invoice, estimate, receipt, ledger, DPR), export centre, backups (+ CLI restore), audit logs, scheduler.
- **Tests:** 22 passing integration tests (`npm test`) — auth (8) and workflows A–I (14).
- **Seed** (`npm run seed`, `-- --demo`) and **restore** CLI verified (backup → restore round-trip, owner can log in afterwards).
- **Public website:** Home, About, Services + detail, Projects + detail, Designs (+ lightbox), Materials catalogue, Contact, Request a Quote (validation, honeypot, timing, attachments, reference confirmation), 404; responsive header with mobile drawer; reduced-motion support; loading/empty/error states.
- Docs: overview, requirements, generated API and schema references, security, deployment, UI mapping.

## Fixes found by tests / verification

- Wage summary returned nothing: `$lookup` used `labours`, but Mongoose names the collection `labour` → now uses `Labour.collection.name`.
- Dev shim advertised `topologyVersion`, making the driver use streaming heartbeats it doesn't implement → connection flagged disconnected after ~10 s. Removed; health now stays `connected`.
- Private file access: `documents:view` no longer grants access to finance/backup files (strict modules).

## Known limitations / decisions

- No MongoDB binary could be downloaded in the build sandbox; tests run against the dev-only wire-protocol shim. Run the suite against a real replica set before production (`MONGODB_URI=... npm test`).
- PDFs print amounts as "INR 1,23,456.00" because the embedded Latin font subsets lack the ₹ glyph.
- Redis/BullMQ intentionally not used (in-process scheduler is sufficient at current scale).

## Next tasks

1. Phase 5: House Design Workspace (floor-wise versions, viewer with zoom/pan/pinch/fullscreen, review → revision → approval), materials catalogue, project material plan, actual supply (planned − supplied).
2. Phase 6: daily work register, site visits, issues, delay tracker, change requests, labour & attendance (bulk entry), expenses.
3. Phase 7: estimates, invoices, credit notes, payments/receipts, ledger overview.
4. Phase 8: communication/WhatsApp logs, reports, team & roles, settings, audit logs, backup & export centre, notifications page.
