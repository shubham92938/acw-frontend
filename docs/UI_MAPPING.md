# UI Reference Mapping

Source: Google Drive folder "UI Screens" (103 PNG screens) + "BUILDCORE — Complete 103-Page Website & ERP Architecture". Screens were inspected individually. They are kept locally in `.design-reference/` (gitignored) and are layout references only.

## Shared visual language extracted

- Off-white canvas (`#F6F7F4`), white cards with 1px `#E5E9E5` borders and ~14px radius, very soft shadows.
- Deep green primary actions; soft-green (`#DCEBE3`) active states, chips and eyebrow labels.
- Manrope for headings, Inter for body. Uppercase grey table headers, soft pill status badges.
- Public header: logo mark (house in rounded green square) + wordmark, centred nav with green underline on active, green "Get a Quote" button. Dark green 4-column footer.
- Auth: split screen — dark green brand panel left, white form card right.
- ERP shell: 220px white sidebar with grouped items, top bar with breadcrumbs, ⌘K search, notifications bell, "+ Quick Actions", avatar. KPI cards, pill tabs with counts, numbered two-column form cards with a sticky summary card, red confirmation modals.

## Screen mapping

Build status of each area is tracked in `DEVELOPMENT_PROGRESS.md`.

| Ref # | Reference screen | Target implementation |
|---|---|---|
| 01 | Homepage | Website (`src/site`) Home — hero, services, process, CTA. Reference statistics replaced by non-numeric principles (no invented numbers). |
| 02 | About Us | About — content from ERP settings (`aboutIntro`, `philosophy`, principal, year). |
| 03–04 | Services, Service Details | Services list + 7 detail pages (editable in ERP). |
| 05–06 | Projects Gallery, Project Details | Projects (only `isPublic` projects; safe fields only). |
| 07 | Materials and Quality | Materials catalogue (informational; no stock). |
| 08 | Contact Us | Contact — details from settings, message form → enquiry. |
| 09 | Get a Quote | Request a Quote — validated, honeypot + timing + rate limit, reference number, ERP notification. |
| 10–14 | Login, Google auth, Forgot, Reset, Invitation | ERP auth pages (Google sign-in is owner-only and only when configured). |
| 15–18 | Dashboard, Notifications, ⌘K, Quick Actions | Dashboard (real aggregates only), notifications centre, global search, quick-create menu. |
| 19–24 | Customers | Customers list/detail/form, enquiry conversion with duplicate check. |
| 25–30 | Projects | Projects list, create wizard, workspace with tabs, team, timeline. |
| 31–36 | Design + Estimates | Design list/upload/viewer; estimates list/builder/PDF. |
| 37–44 | Materials | Catalogue, rate history, project plan, supply entry, planned-vs-supplied. Inventory screens in the reference are **not** built (spec forbids inventory). |
| 45–52 | Site | Daily work register, site visits, issues, photos. |
| 53–58 | Expenses | Expenses with receipts and approvals; labour. |
| 59–72 | Billing | Invoices (5 categories), invoice builder, payments, receipts, outstanding. |
| 73–78 | Communication | Communication log, WhatsApp share/preview, templates. |
| 79–84 | Team | Users, invitations, roles & permission matrix. |
| 85–92 | Reports | Financial, collections, expenses, customers, profitability, site activity, material comparison. |
| 93–103 | Settings, Document Centre, Help, 404, 403, Session Expired | Settings tabs, documents, help, error pages. |

## Screens missing from the references (designed from the shared language)

| Screen | Design approach |
|---|---|
| Public House Designs page | Card grid with style filter and lightbox; illustrated empty state. |
| House Design Workspace (floor-wise) | Floor tabs (Ground/First/Second/Terrace/Site plan/Elevation/Structural…), drawing cards with status pill + version, side panel with version history, approvals timeline and revision requests. |
| Drawing viewer | Full-screen dark viewer with zoom/pan/pinch (react-zoom-pan-pinch), fit/reset, version switcher, download (permission-checked). |
| Design approval | Approval panel: submit → approve/reject/request revision with note; customer approval recorded by staff with method and optional proof. |
| Stage tracker | Vertical stepper of 16 default stages (+ custom), progress bars, completion-request → approval, history. |
| Daily work register | Date-first form card (work done, stage + progress, labour count, materials used, deliveries, issues, next-day plan, photos) + review queue. |
| Labour attendance | Bulk grid: workers × status chips (Present/Absent/Half day/Leave/Holiday) + overtime, day totals; wage summary. |
| Work assignment / completion approval | Task list per project with assignee, due date, completion request and approver action. |
| Change requests (additional work) | Requested → estimated → customer decision → in progress → completed, billable once approved. |
| Site issues / delay tracker | Severity pills, owner, due date, resolution note; delay records with cause, days and impact. |
| Customer ledger / advances | Statement table (date, ref, debit, credit, running balance), opening balance, advance available card, PDF/CSV. |
| Credit notes | From an issued invoice; amount ≤ outstanding with reason. |
| Handover | Checklist (defaults from settings), handover date, documents, status → handed over. |
| WhatsApp logs | Message table with status timeline, retry for failed, "not configured" banner when credentials are absent. |
| Backup / restore / export centre | Dataset export cards (CSV/JSON), backup history, create backup, upload-to-validate; destructive restore via CLI only. |
| Enquiries inbox, audit logs, roles | List + detail drawer patterns from Customers/Team screens. |
