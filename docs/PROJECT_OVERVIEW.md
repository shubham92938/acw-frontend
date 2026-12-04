# Project Overview — ACW — Ajay Construction Works

Two repositories: this one (**acw-frontend**) holds the two frontends, and **[Acw-Backend-](https://github.com/shubham92938/Acw-Backend-)** holds the shared REST API.

| App | Folder | Audience | Port (dev) |
|---|---|---|---|
| Public website | `public-website/` | Prospective customers (no login) | 5173 |
| Private construction ERP | `private-erp/` | Owner and staff only (login) | 5174 |
| Shared REST API | separate repo [Acw-Backend-](https://github.com/shubham92938/Acw-Backend-) | Both frontends | 4000 |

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
- No Redis/BullMQ: the in-process scheduler (`src/jobs/scheduler.js` in the backend repo) handles overdue status refresh and notifications. Introduce a queue only if send volume requires it.

## Technology

- **Frontend:** JavaScript (ES2022+), React 19, Vite 8, JSX, React Router 7, Tailwind CSS 4, shadcn/ui-style components built on Radix UI, Lucide React (only icon set), Motion for React, React Hook Form + Zod, TanStack Query + Table, Recharts, date-fns, Sonner.
- **Backend:** Node.js 20+, Express 5, Mongoose 9, Zod 4, Argon2, jsonwebtoken, Helmet, CORS, express-rate-limit, Multer 2 + file-type sniffing, PDFKit (bundled Inter/Manrope fonts), Nodemailer, AWS SDK v3 (S3/R2), BSON EJSON for backups.
- **Tests:** in the backend repo — Node's built-in test runner + Supertest (22 integration tests covering auth and workflows A–I). Frontend screens are smoke-tested against the running API.

## Repository layout

```
.
├── public-website/        Vite React app — marketing site + enquiry forms
├── private-erp/           Vite React app — construction ERP
├── docs/                  this documentation
└── scripts/               repo tooling (API doc generator)
```

## Design references and branding

The Google Drive folder supplied 103 UI screens and an architecture document (both branded "BuildCore"). They were analysed for layout and component patterns only; every screen is rebranded **ACW — Ajay Construction Works**, and the colour palette follows the project specification (primary `#174C3C`). Sample names, phone numbers, statistics and testimonials in the references are **not** reproduced — the site shows only data entered in the ERP. See `docs/UI_MAPPING.md` for the screen-by-screen mapping and the screens designed from scratch because they were missing.
