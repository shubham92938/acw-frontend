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
