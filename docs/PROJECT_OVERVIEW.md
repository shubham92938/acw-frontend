# Project Overview — ACW — Ajay Construction Works

One repository, three applications sharing one backend:

| App | Folder | Audience | Port (dev) |
|---|---|---|---|
| Public website | `public-website/` | Prospective customers (no login) | 5173 |
| Private construction ERP | `private-erp/` | Owner and staff only (login) | 5174 |
| Shared REST API | `backend/` | Both frontends | 4000 |

Customers never get a portal or login. The public website shows only content the owner explicitly publishes (services, approved portfolio projects, design ideas, catalogue items marked public, consented testimonials). Enquiries submitted on the website appear instantly in the ERP enquiry inbox.

## Architecture

```
Browser ──► public-website (Vite/React) ──┐
                                          ├──► /api/v1 (Express 5, ES modules) ──► MongoDB (replica set)
Browser ──► private-erp   (Vite/React) ───┘          │
                                                     ├──► Object storage (local disk in dev, S3/R2 in prod)
                                                     ├──► WhatsApp Cloud API (official, optional)
                                                     └──► SMTP email (optional)
```

- Frontends call **relative** `/api/...` URLs. In development Vite proxies them; in production a reverse proxy (or the same domain) routes `/api` to the API.
- Authentication uses HTTP-only cookies (short-lived JWT access + rotating refresh token), CSRF double-submit, Argon2id passwords, lockout and session management.
- Authorisation is enforced on the server by permission middleware (`module:action`) plus project scoping for site roles. The UI hides what a user cannot do, but never relies on that for security.
- All financial calculation (totals, GST split, outstanding, allocation, ledger balances, wages, profitability) happens on the server in integer paise.
- No Redis/BullMQ: the in-process scheduler (`backend/src/jobs/scheduler.js`) handles overdue status refresh and notifications. Introduce a queue only if send volume requires it.

## Technology

- **Frontend:** JavaScript (ES2022+), React 19, Vite 8, JSX, React Router 7, Tailwind CSS 4, shadcn/ui-style components built on Radix UI, Lucide React (only icon set), Motion for React, React Hook Form + Zod, TanStack Query + Table, Recharts, date-fns, Sonner.
- **Backend:** Node.js 20+, Express 5, Mongoose 9, Zod 4, Argon2, jsonwebtoken, Helmet, CORS, express-rate-limit, Multer 2 + file-type sniffing, PDFKit (bundled Inter/Manrope fonts), Nodemailer, AWS SDK v3 (S3/R2), BSON EJSON for backups.
- **Tests:** Node's built-in test runner + Supertest (22 integration tests covering auth and workflows A–I).

## Repository layout

```
.
├── backend/
│   ├── src/
│   │   ├── config/        env + database (transactions helper, dev shim switch)
│   │   ├── constants/     permissions & default roles, enums, default public content/templates
│   │   ├── controllers/   one file per domain (auth, team, settings, public, crm, project, design,
│   │   │                  material, billing, payment, ops, comms, insights)
│   │   ├── dev/mongo-shim DEV/TEST-ONLY MongoDB wire-protocol shim (never used in production)
│   │   ├── integrations/  storage (local/S3), email, WhatsApp Cloud API
│   │   ├── jobs/          in-process scheduler
│   │   ├── middleware/    auth/CSRF/permissions, validation, rate limits, uploads, errors
│   │   ├── models/        Mongoose schemas grouped by domain
│   │   ├── routes/        auth router + main router
│   │   ├── scripts/       seed, restore, schema-doc generator
│   │   ├── services/      auth, core (numbering, audit, notifications, settings), files, finance, pdf
│   │   ├── templates/fonts  OFL fonts embedded in PDFs
│   │   └── utils/         errors, HTTP helpers, money maths
│   ├── tests/             integration tests
│   └── uploads/           local private storage (dev only, gitignored)
├── public-website/        Vite React app — marketing site + enquiry forms
├── private-erp/           Vite React app — construction ERP
├── docs/                  this documentation
└── scripts/               repo tooling (API doc generator)
```

## Design references and branding

The Google Drive folder supplied 103 UI screens and an architecture document (both branded "BuildCore"). They were analysed for layout and component patterns only; every screen is rebranded **ACW — Ajay Construction Works**, and the colour palette follows the project specification (primary `#174C3C`). Sample names, phone numbers, statistics and testimonials in the references are **not** reproduced — the site shows only data entered in the ERP. See `docs/UI_MAPPING.md` for the screen-by-screen mapping and the screens designed from scratch because they were missing.
