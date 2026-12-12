# ACW — Ajay Construction Works

A single React/Vite frontend for the public website and a staff workspace interface preview. Rebuilt from the selected landing-page concept in `designs/acw-landing-alternative.png`.

## Run locally

```bash
npm install
npm run dev       # port 5173
npm test          # production build + focused UI smoke tests
npm run build
```

Public routes include home, about, services and service details, projects, designs, materials, contact and quote. `/erp` contains an explicitly labelled interface preview for the staff workspace. The homepage and catalogue imagery are generated concept illustrations, not photographs of ACW projects.

## Scope and limitations

This repository contains frontend code only. Enquiries are not sent or saved; their forms validate and clearly communicate this. Contact details, real project data, customer records and company credentials have not been invented. The workspace has no login or access control and must not be used for confidential information. Its forms and tables use temporary in-memory preview records that disappear on refresh. The module views include interactive detail, attendance, drawing review and itemised draft previews, plus non-official CSV previews. They are **not** production management, accounting, approval, or reporting workflows. See `docs/DEVELOPMENT_PROGRESS.md` for next steps.
