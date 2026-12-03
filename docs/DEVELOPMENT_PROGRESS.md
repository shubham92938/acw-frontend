# Development Progress

_Last updated: 2026-12-03_

## Phase status

| Phase | Scope | Status |
|---|---|---|
| 1. Foundation | Repo, monorepo layout, backend architecture, models, auth, security middleware, docs, tests | ✅ Done |
| 2. Public website | All public pages, enquiry/quote forms wired to API | ✅ Done (content editable from ERP once Settings UI lands) |
| 3. ERP foundation | ERP app shell, auth screens, permission-aware navigation, dashboard | 🔄 Next |
| 4. Customers & projects | Enquiry inbox, customers, projects workspace, stages, team | ⏳ API done, UI pending |
| 5. Designs & materials | Design workspace + viewer, catalogue, plans, supply | ⏳ API done, UI pending |
| 6. Site operations | DPR, visits, issues, delays, change requests, labour, expenses | ⏳ API done, UI pending |
| 7. Financial | Estimates, invoices, credit notes, payments, ledger, PDFs | ⏳ API done, UI pending |
| 8. Comms & reporting | WhatsApp/email, logs, templates, reports, backup/export | ⏳ API done, UI pending |
| 9. Finalisation | Accessibility/responsive pass, E2E checks, deployment hardening | ⏳ |

## Done in this session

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

1. Scaffold `private-erp` (Vite React): theme, API client (CSRF + silent refresh), auth screens, app shell (sidebar, header, breadcrumbs, ⌘K, mobile bottom nav), permission guards, error pages.
2. Dashboard, enquiries inbox, customers, projects workspace.
3. Design workspace + viewer; materials; site ops; financial screens; comms; reports; settings; backup centre.
