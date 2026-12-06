# Development Progress

_Last updated: 2026-12-06 (session 4)_

## Phase status

| Phase | Scope | Status |
|---|---|---|
| 1. Foundation | Repos, frontend layout, backend architecture (now in the separate backend repo), models, auth, security middleware, docs, tests | ✅ Done |
| 2. Public website | All public pages, enquiry/quote forms wired to API | ✅ Done (content editable from ERP once Settings UI lands) |
| 3. ERP foundation | ERP app shell, auth screens, permission-aware navigation, dashboard | ✅ Done |
| 4. Customers & projects | Enquiry inbox, customers, projects workspace, stages, tasks, handover | ✅ Done (team UI moves to Phase 8 settings) |
| 5. Designs & materials | Design workspace + viewer, catalogue, plans, supply | ✅ Done |
| 6. Site operations | DPR, visits, issues, delays, change requests, labour, expenses | 🔄 Next (API done) |
| 7. Financial | Estimates, invoices, credit notes, payments, ledger, PDFs | ⏳ API done, UI pending |
| 8. Comms & reporting | WhatsApp/email, logs, templates, reports, backup/export | ⏳ API done, UI pending |
| 9. Finalisation | Accessibility/responsive pass, E2E checks, deployment hardening | ⏳ |

## Session 4 (2026-12-06) — one frontend app for website + ERP

- **Merged the two frontends into one React app**, at the repo root. There is one `package.json`, one `npm install`, one `npm run build` (output in `dist/`) and one Render Static Site.
  - The public website is at `/` (`src/site`) and the staff ERP at `/erp/...` (`src/erp`). Sign-in is at `/erp/login`, and `/login`, `/admin` and `/dashboard` are shortcuts to it.
  - Customers have no accounts. The website footer has a small **Staff login** link, and the ERP account menu has **View public website**.
  - `src/main.jsx` chooses the area from the URL. Each area is a separate lazy chunk, so website visitors never download ERP code. The ERP router uses `basename: "/erp"`, so ERP code and backend-generated links (notifications, search) keep using ERP-relative paths.
  - The two `index.css` themes were merged into one shared theme. Imports use the aliases `@site/…` and `@erp/…`.
  - SEO: `robots.txt` disallows `/erp`, the ERP sets `noindex`, and `render.yaml` adds `X-Robots-Tag` for `/erp/*`.
- **Render:** `render.yaml` defines the static site. Its `/api/*` rewrite to the backend keeps cookies first-party, and an SPA fallback serves all other paths. Set the backend's `ERP_BASE_URL` to `https://<domain>/erp` so reset and invite emails link correctly. The step-by-step guide is in `docs/DEPLOYMENT.md`.
- **Bug fixed:** after a successful sign-in, the ERP could bounce straight back to the login page. `login()` cleared the whole query cache, which orphaned the mounted session query. It now removes the other cached data and writes the new session into the existing query.
- **Verified:**
  - `vite build` succeeds, and the website entry loads no ERP chunks.
  - Rendered in jsdom against the live API:
    - Every public page, plus redirects from signed-out `/erp/...` to `/erp/login`.
    - The real sign-in form: owner and supervisor reach the ERP, and a wrong password shows an error.
    - Every built ERP screen under `/erp`, with ERP links carrying the `/erp` prefix and the supervisor's permission denials working.

## Session 3 (2026-12-04) — backend moved to its own repo; designs & materials

### Repository split
- The REST API now lives in **[Acw-Backend-](https://github.com/shubham92938/Acw-Backend-)**: a fresh, standalone npm project at the repo root with its own lockfile, `.env.example`, `.gitignore`, README, docs (API, database schema, security, deployment) and doc generators. All 22 integration tests pass there on their own.
- This repo (**acw-frontend**) keeps `public-website/` and `private-erp/`. Root workspaces and scripts now cover the two frontends only. Both Vite dev servers proxy `/api` to `VITE_API_PROXY` (default `http://localhost:4000`).
- Removed here: `backend/`, `scripts/gen-api-docs.mjs`, `docs/API_DOCUMENTATION.md`, `docs/DATABASE_SCHEMA.md` and their intro fragments. They are maintained in the backend repo.

### Phase 5 — House Design Workspace
- **Designs list** (`/designs`): status tabs with server counts, plus project, category and floor filters. Drawing cards show a preview, version, file count and designer.
- **Floor-wise project workspace** (`/designs/project/:projectId`, a screen missing from the reference designs): drawings grouped by site plan, foundation, ground…terrace, with per-floor approval counts and upload-to-floor. Project → Overview → House designs opens it.
- **Drawing detail** (`/designs/:id`):
  - Viewer with zoom, pan, pinch, double-tap and fullscreen for images. PDFs render through a same-origin blob URL, so the API keeps `frame-ancestors 'none'`. DWG/DXF can be downloaded.
  - Multi-file tabs.
  - Read-only version history, where you can view any old version.
  - New version upload (minor or major) that lists the open revision requests.
  - Submit, approve, reject or request revision; reject and request revision need a note.
  - Record the customer's decision: approver, method, date and an optional signed document.
  - Revision requests (internal or from the customer), approval timeline, and editing details (category and floor are locked while approved). Archive and restore.

### Phase 5 — Materials (not inventory)
- **Catalogue and rates:** search, category counts, status and CSV export. The material drawer shows the image, rate history, update rate (with effective date and note) and usage by project. The add/edit form includes a public-catalogue toggle with an optional indicative price.
- **Project material plan** (`/materials/plans/:projectId`):
  - KPIs for planned value, supplied value, variance and over-supplied/unplanned lines.
  - Planned vs supplied table where **remaining = planned − supplied**, with progress and a flag for over-supply.
  - Add multiple lines (rate snapshot, or an override that is recorded), and edit with a required reason.
  - Remove is blocked once there are supply records.
  - Finalise and reopen, change history and CSV export.
- **Actual supply:** record a delivery, return or correction, with challan documents and plan/remaining context. Supply defaults to the plan rate and warns about unplanned materials. The list shows filters, totals and an unbilled amount. The drawer shows documents, and only the challan, supplier, notes and billing fields can be edited. Invoiced records are locked, so changes go through correction entries.
- **Suppliers:** list, add and edit, with validation for GSTIN, phone and email.
- **Verified:**
  - Upload → submit → request revision (a note is required) → v1.1 → approve → customer approval.
  - Plan of 100 bags, 40 supplied, 60 remaining.
  - jsdom render of every new screen as owner, designer, material manager and supervisor. Permission and project-scope denials were correct, and there were no runtime errors apart from jsdom's missing `URL.createObjectURL`.
  - `vite build` is clean.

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

- No MongoDB binary could be downloaded in the build sandbox; tests run against the dev-only wire-protocol shim. Run the backend repo's suite against a real replica set before production (`MONGODB_URI=... npm test`).
- PDFs print amounts as "INR 1,23,456.00" because the embedded Latin font subsets lack the ₹ glyph.
- Redis/BullMQ intentionally not used (in-process scheduler is sufficient at current scale).

## Next tasks

1. Phase 6: daily work register, site visits, issues, delay tracker, change requests, labour & attendance (bulk entry), expenses.
2. Phase 7: estimates, invoices, credit notes, payments/receipts, ledger overview.
3. Phase 8: communication/WhatsApp logs, reports, team & roles, settings, audit logs, backup & export centre, notifications page.
