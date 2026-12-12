# Frontend implementation status

This is an honest status of the current **single React frontend preview**, not a claim that all Drive reference screens or a production ERP are complete. Data and files are in-memory, unauthenticated and reset on refresh. UI filtering is not access control. No backend, actual integrations or warehouse inventory were added, in accordance with the requirements.

| Area | Current frontend status | Still to review or complete |
| --- | --- | --- |
| Public pages and enquiry | Responsive routes, concept imagery, detailed local enquiry summary | Approved ACW content and real-browser/device QA; enquiry is not sent |
| Dashboard, search, customers & projects | Sample-backed dashboard, workspace search, cards, customer/project-scoped views, stage timeline | Reference-by-reference comparison and accessibility/device QA |
| House designs & files | Drawing previews, version/review UI, project file library, filtering and pagination | Full reference review; preview statuses are not approvals, files are not uploaded |
| Materials | Catalogue, project plan, delivery/return previews, scoped filters, quantity comparison and example/session material images | Full reference review; no actual supply verification, financial totals or inventory |
| Site & labour | Daily site report preview, session photos, site records, a project-filterable visit calendar, assignments and bulk attendance preview | Deeper reference-driven site/labour workflows still need work |
| Estimates, invoices, expenses & payments | Itemised draft UI and estimate builder, generic registers | Full specialised screens, verified calculations and financial workflows are not implemented; no official records or offers |
| Communication & reports | Editable work report, consent-gated manual WhatsApp handoff, preview reports and CSV | Other reference-specific layouts and export/document workflows need work; no delivery is confirmed |
| Team, settings & notifications | Generic temporary preview forms | Reference-specific screens remain incomplete; no invitations, permissions, settings or notifications are actually applied |

## Large demo

Use **Load large demo** in the preview banner, then confirm replacement. It supplies 1,524 fictional linked records: 32 customers and 42 projects, including the original small samples. Phone numbers are placeholders, emails use `example.invalid`, amounts are illustrative and photos/diagrams are concepts. The action replaces all current temporary records and disappears on refresh. **Restore samples** returns to the original small set.

## Material images

Public material examples and selected fictional catalogue records use AI-generated images, not actual ACW products. In the ERP, catalogue records can have a JPG or PNG (up to 5 MB) selected for the session. It appears in linked material plan and supply views, customer material views and material selectors. Unpictured records display a neutral placeholder instead of a guessed image. Nothing is uploaded or retained on refresh; the public examples do not change when editing ERP previews.

## Verification and limits

The automated suite exercises every workspace module with the large sample dataset and covers a subset of cross-module flows, validation, scoping and previews. Passing tests does not prove all workflows or visual fidelity. Headless Chromium viewport checks cover 28 routes from 240 to 2560 pixels and selected interactions. Physical-device, other-browser, full accessibility, local-file viewing, performance and external WhatsApp handoff checks remain outstanding. The current build warns that the main JavaScript chunk exceeds Vite's 500 kB advisory threshold. The 102 images in the supplied Drive UI folder were listed, but not all have been visually inspected or implemented.
