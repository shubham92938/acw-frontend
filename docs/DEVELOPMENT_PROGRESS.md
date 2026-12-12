# Development progress

## 2026-12-09 — fresh frontend rebuild

At the user's explicit request, the previous application files were cleared and the frontend was rebuilt in this repository, keeping Git history and the selected visual concept. One React/Vite application contains both public routes and the `/erp` workspace preview; no server code was created.

### Implemented
- Responsive landing page based on the selected cinematic concept, with generated architectural and material illustrations labelled as concepts.
- About, services and seven service detail pages, projects, designs, materials, contact, quote and not-found routes.
- Responsive navigation, mobile menu, accessible labels and focus styles, public forms with native validation and an honest unsent state.
- Staff workspace navigation and empty-state shells for the requested modules, including selectable design, materials and site tabs. No private records or sample financial figures.
- Production build and jsdom smoke tests for navigation, form preview and workspace tabs.

### Not complete
- The project, design and material galleries do not contain approved ACW content. Enquiries are not transmitted or stored.
- The workspace has no authentication, authorization or data persistence. Its module shells are not full CRUD, financial, drawing viewer, attendance, reporting or communication workflows; do not use them for real private data.
- Browser/device visual QA and comprehensive accessibility tests remain to be done. All 103 reference filenames were listed in a prior session; only homepage, services and dashboard screenshots were visually examined in that session.

### Next task
Build out the workspace frontend module by module, beginning with customer and project management screens and their loading, empty, error and validation states; then implement the floor-wise design and material-planning workflows. Keep these honest frontend-only previews until an authorized data service is available.

## 2026-12-09 — interactive frontend workspace

- Replaced generic empty-state shells with temporary, in-memory create/edit/view/remove interfaces for all workspace navigation areas, including customer, project, stages, tasks, handover, design, materials, site, labour, estimates, expenses, invoices, payments, ledger, communication, team, reports, documents, notifications and settings. Tables have search, sorting and pagination. Records exist only in React state and are lost on refresh; the interface prominently warns users not to enter private or financial data.
- Added project-linked material catalogue / plans / supply workflows. Planned and actual quantities remain separate; returns reduce net supply, excessive returns and duplicate project/material plans are blocked, and remaining is planned minus net supplied. No warehouse inventory was added.
- Added a floor-wise drawing preview, local image/PDF file preview, image zoom/pan/pinch and fullscreen controls, a version list, duplicate version checks and a revision flow that prevents editing/removing an approved preview version.
- Added optional public quote reference-file selection with count, type and size validation. Files and forms are not sent or saved.
- Tests: production build, public navigation and quote state, customer → project → material plan → supply, return validation, approved design → revision, and smoke checks opening each workspace module form in jsdom.

### Remaining limitations / next work
- This is still a frontend-only prototype, not a completed or secure business system. There is no actual authentication, authorization, persistence, enquiry transmission, messaging, PDF issuance, reports/export, financial calculation, ledger reconciliation, batch attendance, project activity history or genuine approval enforcement. Amount fields are non-authoritative preview data.
- Test drawing viewer gestures, keyboard behaviour, mobile layouts and forms in real browsers and devices; jsdom does not verify visual presentation, fullscreen, image gestures or PDF viewing.
- Continue implementing specialised frontend workflows (bulk attendance, detailed estimate/invoice line editors, customer and project detail views, design review and approval history, reports/export UI) without misrepresenting any integration as live. Real records and security require a separately authorised service, outside this frontend-only scope.

## 2026-12-09 — detailed frontend workflow pass

- Added linked customer and project detail panels with navigable related records, stages, drawings, material planning, site issues and other preview sections.
- Added bulk attendance entry with worker/project/date selection, duplicate replacement confirmation and session-only updates.
- Added itemised quotation and invoice draft editors with item snapshots and field validation. They intentionally do not compute totals, issue documents or create financial obligations.
- Added drawing review/revision history and notes, version-linked approval-note forms, project/customer consistency checks, and date validation. These are UI simulations, not real approvals or authorization.
- Added preview-only project, material, attendance and daily work reports and CSV downloads; exports are explicitly labelled non-official and escape spreadsheet formula prefixes.
- Tested the production build and six automated jsdom/unit tests, including linked records, bulk replacement, material quantities, drawing review/revision, itemised drafts, report preview and CSV escaping.

### Still incomplete / next task
This remains a frontend prototype: records disappear on refresh and are not protected; no real authentication, persistence, enquiry submission, official financial calculations, payment allocation, PDF generation, integrations or server-enforced permissions exist. Real customer/project content has not been supplied. Browser/device accessibility and visual testing, actual file-viewer gestures and end-to-end real-data workflows remain unverified. Next, conduct a real-browser mobile/accessibility pass and continue the remaining specialised frontend states and workflows, keeping all unfinished integrations explicitly identified.

## 2026-12-09 — fictional sample data

- Added clearly identified fictional examples to the public projects, designs and materials galleries, with category filters and enquiry links. Home shows an example project selection; imagery remains generated concept art, not completed ACW work.
- The staff preview now starts with linked fictional sample records for all workspace areas, including customers, projects, stages, drawings, project-specific material plans, deliveries/returns, labour, draft financial screens and reports. Sample contact details are non-working placeholders; amounts are examples only.
- Added confirmation-protected **Clear preview** and **Restore samples** controls. Both replace all temporary session records; refresh reloads the fictional examples and discards edits. No records are persisted and no live services were introduced.
- Verified the production build and nine unit/jsdom tests, including sample relationships, the 500 planned / 320 net supplied / 180 remaining example, clear/restore confirmation and gallery filters. Real-browser visual and accessibility checks are still outstanding.

### Next task
Replace the illustrative catalogue and projects with approved content when supplied, and continue real-browser QA and frontend workflow refinement. Authentication, persistence, real enquiry submission and authoritative financial operations remain outside this frontend-only preview.

## 2026-12-09 — customer-centred workspace and reporting

- Added searchable customer cards linking to customer-specific project workspaces. Project scope filters linked drawings, material plans and deliveries, construction stages, site updates and draft documents; the existing customer detail/edit flow remains available.
- Added a one-project work-report composer with selectable sections, editable preview, copy action and an explicit, consent-gated WhatsApp handoff. Draft line items are labelled unverified, internal expenses are excluded from generated reports, and no message is sent or delivery recorded by the app.
- Added unit and production-bundle jsdom tests covering customer/project filtering, absent records, material returns, draft scope, number validation, edited reports and handoff confirmation. UI filtering does not provide authorization; all records are fictional or temporary, and no confidential data should be entered.
- Real-browser/device visual and accessibility QA, secure access and persistence, verified financial records and any automatic messaging remain unimplemented; this is still a frontend-only preview.

## 2026-12-09 — public planning and enquiry improvement

- Reviewed the provided enquiry and project gallery designs and a focused set of construction resources, including BIS homeowner guidance; see `RESEARCH_NOTES.md`. This was not a review of 1,000 websites or a full book review.
- Added new local, explicitly conceptual hero and planning visuals, a simple planning section, and a more detailed enquiry covering plot versus built-up area, floors, room priorities, timeline, project and materials budgets, material quantities and optional files.
- Added a copyable enquiry preview, not a submission. No backend, cost estimate, calculated structural/material quantities, file upload, real contact data or claimed delivery was introduced. Do not enter private data in this prototype.
- Automated tests cover the enquiry summary and existing workflows. Real-browser responsive and accessibility checks remain outstanding.

## 2026-12-09 — ERP dashboard and project overview pass

- Re-examined the supplied dashboard, customer listing, project overview, project material planner and daily site report screens. Used their card, project table, stage snapshot and compact list patterns while retaining the requested customer-card flow and ACW branding.
- Replaced the generic dashboard placeholders with record-derived project/customer/work/invoice counts, a project and stage table, quick navigation, daily work, open assignments and enquiry previews. The dashboard links projects to the matching customer workspace and validates the project scope.
- Expanded each customer overview with per-project construction stage cards and project material plan / net supply / remaining quantities. No fabricated financial totals, chart values, claimed live updates or automatic messages were introduced.
- Production build and 17 unit/jsdom tests pass, including dashboard navigation, correct customer/project scope, sample quantities and empty-state rendering. Real-browser visual, mobile and accessibility testing remain outstanding. This is a partial design implementation, not all 103 reference screens; the app is still frontend-only, unauthenticated and non-persistent.

## 2026-12-09 — customer project files

- Added a shared project file library in each customer's **Project files** tab and in the sidebar **Documents** workspace. Staff can choose a linked project, classify an image, drawing or quotation, select a JPG/PNG/PDF (5 MB limit; house images JPG/PNG), preview it and remove its temporary record after confirmation. The two views use the same document records; customer views filter by their linked projects.
- Added clearly fictional sample house concepts for two projects, an illustrative non-construction floor-plan graphic and a sample quotation graphic. These are not actual projects, technical drawings or verified quotations. The earlier advanced document register remains available in Documents.
- File selections stay in React memory only and disappear on refresh; samples return. No uploads, automatic delivery, private access, official estimates, or file-to-drawing/quotation record conversion exist. Work report sharing does not include these files. Do not use private records.
- Production build and 19 tests pass, including file validation, project/customer filtering, shared sidebar records, deletion and existing functionality. Real-browser device, file-preview and accessibility QA remain outstanding.

## 2026-12-09 — site reports, page-by-page pass

- Inspected the supplied **Create Site Report** and **Site Report Details** screens and built a specialised Daily work / Site Reports page within the existing Site Operations navigation. The list includes search, project filtering, pagination and non-official CSV export; the mobile-responsive editor and detail view cover project, date, work category, supervisor, labour, materials, observations, next plan and optional photos.
- Kept daily work in the existing project-linked records so customer site-work and work-report previews still include it; a detail link opens the corresponding scoped customer. Other Site Operations tabs remain available. Inputs are validated; JPG/PNG photos are limited to three at 5 MB each and stay in memory.
- These are temporary previews, not real submitted or approved reports. The labour cost is unverified and no expenses or invoices are generated; descriptive delivery notes do not alter material supply. Photos are not included in customer message handoffs. No data or files persist and no backend, authentication, or automatic communication was added.
- `npm test` passes the production build and 21 automated tests, including site-report validation, creation, editing, customer project linkage and removal. Real-browser visual, mobile, photo-preview and accessibility QA remain outstanding. Other ERP pages still require deeper reference-driven review; the complete design folder has not yet been implemented or visually checked screen-by-screen.

## 2026-12-09 — house plans library, page-by-page pass

- Inspected the supplied **House Plans Library** reference and reworked the All Drawings view into project-scoped cards with categories and counts, image or PDF placeholders, versions and clearly marked preview statuses. Search, pagination and CSV remain available, along with a retained sortable table view, floor-plan tab, approval notes, file viewer and review/revision interactions.
- Added a project-scoped link from each customer's House designs section, and a fictional, explicitly non-technical floor-plan illustration. Selected JPG/PNG/PDF files remain in browser memory and are not automatically copied into the separate project file library. Drawing statuses are simulated, not actual approvals.
- Kept revision family identity fixed once related revisions exist and prevent removal of an original while preview revisions depend on it. New revisions do not inherit the original file or illustrative image; an attachment can be removed from a draft preview.
- Build and 23 automated tests pass, including category/project filters, card/table modes, attachment previews, scoped navigation and revision integrity. Real-browser visual, file, mobile and accessibility QA remain outstanding. Other ERP screens still need reference-driven page-by-page work.

## 2026-12-09 — estimate builder, page-by-page pass

- Used the supplied **Project Estimate Builder** screen as a layout reference for a project-linked, two-column estimate draft editor. The existing estimate register, generic draft editor and customer-scoped reports remain available. The builder opens for a new draft or an existing register entry; the customer Charges & documents view links to a new draft for that project.
- Added editable manual lines and snapshot copying from the selected project's material plans or from the material catalogue. Quantities, units, rates, discounts and taxes are validated as inputs; copied values do not change the catalogue, material plan or actual supply. Project/customer consistency, dates, duplicate plan copies and unsaved builder cancellation are checked.
- Estimates, rates and statuses are session-only previews and not quotations, offers, approvals or invoices; no totals, tax, discounts, PDF documents or financial balances are calculated or issued. No records are persisted or sent. This intentionally retains the prior non-authoritative financial-preview requirement rather than copying the reference's financial totals as if verified.
- Production build and 26 automated tests pass, covering validation, snapshot isolation, customer/project linkage and existing drafts. Real-browser mobile, accessibility and visual QA remain outstanding. Other screens still require page-by-page design review.

## 2026-12-09 — customer message composer, page-by-page pass

- Used the supplied **WhatsApp Message Preview** design as a reference for a two-column report composer with editable text and an illustrative live message preview. The composer is available both in a customer’s **Work report** tab and from **Communication** in the sidebar; the existing communication-note register remains available.
- Added project-scoped starting-section presets for progress, materials, issues and unverified draft charges. Customer and project selection remain UI filters rather than security controls. Custom text edits must be reset before changing report sections or project, and in-page customer/tab changes ask before discarding composer changes.
- The preview has no simulated delivered checkmarks, timestamps or attachment claims. Files are not included. WhatsApp handoff still needs a manually entered international number and explicit confirmation tied to the selected customer, project, number and current message; the user must send it there. Empty, oversized and unencodable text cannot open the handoff; the app does not send, store or confirm delivery.
- Production build and 28 automated tests pass, including project/customer scoping, live text, consent invalidation, empty/long messages and discard confirmations. Real-browser visual/mobile/accessibility and actual external-app handoff QA remain outstanding. Other ERP pages still need reference-by-reference review.

## 2026-12-09 — broader demo, material and quality pass

- Re-listed the supplied UI reference folder and visually reviewed the material catalogue, project material planner and project timeline designs. Added catalogue/plan/supply filters and record-derived counts, project-linked delivery and return shortcuts, and a scoped customer timeline using only actually entered stage dates (no invented bars for missing date ranges).
- Added a confirmation-gated **Load large demo** option with 1,524 fictional linked records (32 customers, 42 projects). The regular small sample remains the default; switching or restoring replaces the current session and refresh resets it. Demo names, amounts, status and images do not represent ACW records, offers or delivered messages.
- Added local workspace search for customers, projects, drawings, files, site work, catalogue items and draft estimates; links carry local navigation state and remain UI filters rather than access controls. Added document search, category filters and pagination for larger datasets.
- Fixed stale pagination after sample replacement, blocked project/customer reassignment when related preview data exists, validated references before preview save, and corrected floating-point noise in material delivery/return calculations. No warehouse inventory, authoritative totals or real approvals were introduced.
- Repeated the production build and automated suite; 38 tests pass, including large-dataset traversal across all workspace modules, linked-record invariants, search scope, decimal returns and timeline validation. Real-browser/device, accessibility and actual external handoff QA remain outstanding. Vite warns that the main JS chunk exceeds 500 kB; performance/code-splitting work remains. `FEATURE_STATUS.md` records the substantial work that remains, including many reference screens not yet visually inspected or implemented.

## 2026-12-09 — material imagery and site visits

- Added four distinct AI-generated, unbranded example images for cement, reinforcement steel, bricks and coarse aggregate in the public examples and explicitly associated matching fictional catalogue records. Added session-only JPG/PNG image selection (5 MB maximum) on catalogue entries, reused in project plans, supplies, customer project views and material selection previews. Records without a known image get a neutral placeholder; no misleading category-based guess is used. Public examples are separate from ERP preview records.
- Added a project-filterable, month-based site visit calendar connected to the existing session records and detail editor, with a compact mobile list. It does not schedule visits or send notifications.
- Added automated tests for material imagery, image validation and session links, plus calendar filtering and record selection. `npm test` passed 42 tests and the production build. Browser/mobile/accessibility QA and the outstanding reference-by-reference work remain; see `FEATURE_STATUS.md`. The Vite chunk-size warning remains.

## 2026-12-09 — responsive layout pass

- Audited public and ERP layouts in headless Chromium at viewport widths from 240 to 2560 pixels. Fixed narrow-screen workspace banner overflow, undersized customer/drawing controls, public navigation collisions around tablet widths, small-screen heading and hero sizing, and visit-calendar controls. Kept tables independently scrollable rather than hiding overflow at the page level.
- Fixed the mobile workspace search button, whose icon and accessible name were hidden at the mobile breakpoint. Added a durable optional Chromium regression suite covering route overflow and selected menus, dialogs, material, site, estimate and customer workflows. It also checks hero CTA overlap and calendar filter containment.
- Verified 28 routes at nine widths and selected interactions at four widths in headless Chromium; the suite passes. These checks do not cover every screen state, physical device, other browser engine or full accessibility audit.
