# Changelog

All notable changes to this project. Dates are in IST.

## [Unreleased]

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
