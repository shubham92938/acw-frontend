# ACW — Ajay Construction Works

A single React/Vite frontend for the public website and a staff workspace interface preview. Rebuilt from the selected landing-page concept in `designs/acw-landing-alternative.png`.

## Run locally

```bash
npm install
npm run dev       # port 5173
npm test          # production build + focused UI smoke tests
npm run build
```

Public routes include home, about, services and service details, projects, designs, materials, contact and quote. `/erp` contains an explicitly labelled interface preview for the staff workspace. Public project, design and material galleries contain clearly labelled fictional examples; imagery is generated concept art, not photographs of ACW projects.

## Scope and limitations

This repository contains frontend code only. Enquiries are not sent or saved; their forms validate and clearly communicate this. Real company contact details, project records, customer records and company credentials have not been supplied. The workspace initially loads fictional sample records and amounts, not real business data. The workspace has no login or access control and must not be used for confidential information. Its forms and tables use temporary in-memory preview records: changes disappear and fictional samples return on refresh. Use Clear preview or Restore samples to manage the current session; both require confirmation and replace all current preview records. The module views include interactive detail, attendance, drawing review and itemised draft previews, plus non-official CSV previews. They are **not** production management, accounting, approval, or reporting workflows. See `docs/DEVELOPMENT_PROGRESS.md` for next steps.

## Customer workspaces and reports

Open **Customers** in the workspace and select a customer card to explore their linked projects, drawings, material plans and deliveries, site work and draft documents. The project scope selector filters the view. Prepare a report for one project, choose the sections, edit and review its text, and optionally copy it or open a prefilled WhatsApp message after entering a recipient and confirming permission. You must send it yourself; files are not included and delivery cannot be confirmed. Draft charges are unverified and no balance or official total is calculated. Filtering is a user-interface convenience, **not authorization**; do not put real customer information into this preview.

The public project enquiry can capture plot and built-up areas, floors, room priorities, timeline, project budget and material needs. Its copyable summary is a local preview only: nothing is saved or sent, files are not included, and no quotation or engineering quantities are calculated. Images are AI-generated concepts. See `docs/RESEARCH_NOTES.md` for the focused design and construction research and its limits.

The ERP overview follows the supplied dashboard patterns using the current temporary records. Select a project in the dashboard to open its customer's workspace, including stage and material snapshots. These are not real-time project data or financial reporting.

To try project attachments, open a customer and choose **Project files**, or use **Documents** in the sidebar. Select a project and add a JPG, PNG or PDF up to 5 MB (house images: JPG or PNG). Demo house images, a drawing and quotation are fictional. Files exist only in memory, are not private, are not uploaded or sent, and are lost on refresh. File records do not automatically become drawing versions or quotation drafts; reports do not include attachments.

### Daily site report preview

Under **Site Operations → Daily work**, create, review, edit, filter and remove project-linked daily site report previews. Optional JPG/PNG site photos (up to three, 5 MB each) are temporary and are not included in customer report messages. Work descriptions appear in the linked customer workspace and work-report preview. Labour cost is unverified; delivery notes do not change supply records. Nothing is submitted, approved or saved, and these screens must not be used for private data.

### House plans library preview

**House Designs → All drawings** offers project/category filters, card and table views, and project-linked version and review previews. Each customer's **House designs** tab links back to the scoped library. Attach JPG/PNG/PDF files (up to 5 MB) to drawing versions for this session; the sample plan is fictional and not suitable for construction. Drawing attachments are separate from the project file library and are not uploaded, approved or saved.

### Project estimate builder preview

In **Estimates & quotations**, open the estimate builder or select **Builder** for an existing draft. You can also start a project-scoped draft from a customer's **Charges & documents** tab. Add manual items or copy editable snapshots from the material catalogue or that project's material plan. These snapshots do not update plans, catalogue rates or actual supply. Values and statuses are unverified, and no totals, quotation, invoice or offer are calculated, issued or saved. All changes disappear on refresh.

### Customer message preview

The **Communication** sidebar or a customer's **Work report** tab can prepare a project-scoped update and show an illustrative live message preview. Starting-section presets can be customised. Reset edited text before changing the project or report sections. A number and explicit permission confirmation are required to open a prefilled WhatsApp link; the user must send it manually. No file is attached, no message is sent by this frontend, and delivery is not recorded. Composer state is temporary and must not contain private data.

### Large fictional demo and workspace search

Choose **Load large demo** in the workspace banner and confirm to replace the current session with 1,524 linked fictional records, including 32 customers and 42 projects. The data, prices, contact details and images are examples only. **Restore samples** returns to the smaller dataset; refresh also resets changes. Search the workspace from the top bar, filter project files, and explore scoped material plans, supply and customer project timelines. None of this is secure storage or actual company activity. See `docs/FEATURE_STATUS.md` for what remains incomplete.

Material examples include AI-generated imagery, not verified products. In the ERP catalogue, you may select a JPG or PNG (up to 5 MB) for a temporary material record; its image also appears in related project material views. Images are not uploaded or saved and disappear on refresh. The Site visits tab includes a temporary, project-filterable calendar; it does not schedule or notify anyone.

### Responsive browser checks

The optional Chromium suite checks public and ERP routes across viewport widths from 240 to 2560 pixels, plus navigation, forms and selected customer workflows. Install a supported Chromium browser and its system libraries, then run:

```bash
npm ci
npx playwright-core install chromium   # or use an existing Chromium installation
npm run test:responsive
```

To use a specific browser executable, set `CHROMIUM_EXECUTABLE_PATH` to its path. The script starts a temporary local Vite server and stops it when finished. These automated Chromium checks do not replace testing on physical devices or in other browsers.
