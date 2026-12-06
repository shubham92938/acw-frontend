# Changelog

All notable changes to this project. Dates are in IST.

## [Unreleased]

### Changed (2026-12-06)
- The public website and the private ERP are now **one app**, with one install, one build and one deploy. The ERP lives under `/erp` (sign-in at `/erp/login`), and the website footer has a Staff login link. `public-website/` and `private-erp/` were replaced by `src/site/` and `src/erp/`.
- Added `render.yaml` (one static site, with an `/api` rewrite to the backend and an SPA fallback) and `public/robots.txt`.

### Fixed (2026-12-06)
- After signing in, the ERP sometimes returned to the login page instead of opening.

### Changed (2026-12-04)
- The backend API moved to its own repository, [Acw-Backend-](https://github.com/shubham92938/Acw-Backend-). This repo now contains only `public-website/` and `private-erp/`. API and database docs live with the backend.

### Added (2026-12-04, Phase 5)
- House Design Workspace: designs list, floor-wise project workspace, drawing detail with a zoom/pan/pinch/fullscreen viewer, versions, review actions, customer approval recording, revision requests and approval timeline.
- Materials: catalogue with rate history and images, suppliers, project material plan (rate snapshots, remaining = planned − supplied, finalise/reopen, history) and actual supply records with documents and corrections.

### Added (2026-12-04)
- Private ERP app: app shell, auth screens, dashboard, enquiries inbox with conversion, customers, projects workspace (stage tracker, work assignment with completion approval, handover, activity).

### Security (2026-12-04)
- Customer and project financial fields (outstanding, opening balance, budget, estimates) are no longer returned to roles without finance permissions.

### Fixed (2026-12-04)
- Dashboard `approvals.completions` count; search/notification deep links; multipart JSON field decoding.

### Added (2026-12-03)
- Monorepo with npm workspaces: `backend`, `public-website`, `private-erp`.
- Backend REST API (`/api/v1`, 218 endpoints) covering auth, RBAC, CRM, projects, house design workspace, materials (catalogue/plan/supply — no inventory), estimates, invoices, credit notes, payments, ledger, expenses, labour, site operations, communications (WhatsApp Cloud API, email), reports, PDFs, backup/export, audit logs.
- Integration test suite (22 tests) covering workflows A–I.
- Seed script with optional development demo data; CLI restore with dry-run.
- Public website (all pages + quote/contact forms).
- Documentation set in `docs/` with generated API and schema references.

### Decisions
- Design references branded "BuildCore" are used for layout only; all UI branded ACW — Ajay Construction Works with the specified palette.
- Reference screens for warehouse inventory are intentionally not implemented.
- Reference statistics/testimonials are not reproduced; the website renders only ERP-managed content.
