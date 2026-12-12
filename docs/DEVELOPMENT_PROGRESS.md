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
