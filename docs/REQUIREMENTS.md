# Requirements

Condensed from the master development brief. This file is the acceptance reference; deviations must be recorded in `CHANGELOG.md`.

## Non-negotiables

- Brand **ACW — Ajay Construction Works** everywhere (design references say "BuildCore" — always rebrand).
- Stack exactly as specified: JavaScript (`.js`/`.jsx` only — no TypeScript), React + Vite, Tailwind, shadcn/ui-style + Radix, Lucide, Motion, RHF + Zod, TanStack Query/Table, Recharts, date-fns, Sonner; Node + Express (ES modules) + MongoDB/Mongoose. No Next.js, PostgreSQL, Prisma, PHP, Firebase-as-DB or microservices.
- **No warehouse inventory**: no stock in/out, reorder levels, valuation, transfers or adjustments. Materials = catalogue + project plan (rate snapshot) + actual site supply.
- No fake features, fake integrations, random dashboard numbers, invented business details, credentials or testimonials. Unconfigured integrations show a clear "configuration required" state.
- ERP data is never public; customers have no portal or login.
- No auth tokens in `localStorage`/`sessionStorage`. Permissions and money calculations are enforced on the server.
- `.env` and credentials are never committed; `.env.example` files document every variable.

## Public website

Home, About, Services (7 detail pages), Projects (published only), House Designs, Materials catalogue (informational), Contact, Request a Quote, 404.
Quote/contact forms: client + server validation, honeypot, minimum fill time, rate limit, duplicate-submission guard, optional attachments (type-sniffed, size-limited), unique reference (`ENQ-YYYY-NNNN`), saved and visible in the ERP with a notification. Editable company/contact/about content comes from ERP settings.

## ERP modules

1. **Auth** — email/password login, logout, forgot/reset password, invitation acceptance, lockout after repeated failures, session list and revoke, session-expired page, optional owner-only Google sign-in.
2. **Users, roles, permissions** — default roles Owner, Admin, Project Manager, Site Supervisor, Accountant, Designer, Material Manager, Employee; custom roles from a permission matrix; owner cannot be demoted/deactivated.
3. **Dashboard** — real aggregates only (projects by status, receivables, collections, expenses, pending approvals, site activity, enquiries).
4. **Enquiries & customers** — inbox, status, assignment, notes, conversion to customer (+ optional project) with duplicate detection on phone/email.
5. **Projects** — 10 statuses (enquiry, planning, design, quotation, approved, in_progress, on_hold, completed, handed_over, cancelled) with enforced transitions; workspace tabs; team assignment; activity timeline; public portfolio profile; handover checklist.
6. **House Design Workspace** — floor-wise drawings, versions (never overwritten), revision requests, internal and customer approvals; statuses Draft / Under Review / Revision Requested / Approved / Rejected / Archived; viewer with zoom, pan, pinch and full-screen.
7. **Stage tracker** — 16 default stages + custom, progress, completion request → approval, history.
8. **Materials** — catalogue with rate history; project plan locks project rate and catalogue rate at planning; actual supply (deliveries/returns with challan, transport); remaining = planned − supplied; over-supply flagged.
9. **Estimates / quotations** — itemised sections, tax, snapshots, versions, status flow, PDF, conversion to material plan and invoices.
10. **Site operations** — daily work register (DPR) with review, site visits, issues, delays, work assignments, change requests (additional work) with customer approval.
11. **Labour & expenses** — workers, bulk attendance (Present/Absent/Half Day/Leave/Holiday + overtime), wage summary, labour payments (auto-expense), expenses with receipts and approval.
12. **Invoices** — categories Material, Labour, Design, Service, Additional work; statuses Draft / Issued / Partially Paid / Paid / Overdue / Cancelled; immutable after issue; atomic numbering; credit notes; PDF.
13. **Payments** — full/partial/advance, allocation across invoices, receipts (PDF), void with reason, idempotency.
14. **Customer ledger** — opening balance, invoices, payments, credit notes, adjustments, running balance, PDF/CSV.
15. **Communication** — call/visit/message logs, WhatsApp Cloud API (official) template sends with PDF, email, templates, delivery status webhook, retries, logs.
16. **Team, notifications, settings** (company, documents, numbering, tax & bank, INR), **audit logs**, **reports** (CSV/PDF), **backup & export centre**.

## UI / UX

Colours: primary `#174C3C`, charcoal `#202923`, background `#F6F7F4`, white, soft green `#DCEBE3`, secondary text `#6B746F`, borders `#E5E9E5`, warning `#D97706`, error `#DC2626`, success `#16845B`. Headings Manrope, body Inter. ERP: sidebar + header with breadcrumbs; mobile bottom navigation + drawer. Restrained motion honouring `prefers-reduced-motion`. Every data view handles loading, empty, error, permission-denied and not-found states. Responsive and accessible (labels, focus states, keyboard navigation, contrast, skip link).

## Workflows that must be tested

| ID | Workflow | Automated test |
|---|---|---|
| A | Public enquiry → ERP inbox → customer (duplicate check) → project with stages | `02-workflows` A |
| B | Floor-wise design upload → review → revision → new version → approval → customer approval | B |
| C | Material plan with rate snapshot → catalogue rate change → supplies/returns → planned vs supplied | C |
| D | Estimate → send → revise (new version) → approve → convert to invoice → PDF | D |
| E | DPR → approval updates stage; bulk attendance + wages; change request approval gate | E |
| F/G | Invoice from supplies → issue (double-billing guard, immutability) → partial/advance payments, idempotency → allocation → credit note → ledger → void | F/G |
| H | Server-side permission enforcement and project scoping; custom roles | H |
| I | Integrations without credentials are honest; public API leaks nothing; dashboard/report/backup/audit | I |
