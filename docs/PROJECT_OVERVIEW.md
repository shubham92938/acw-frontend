# Project Overview — ACW — Ajay Construction Works

Two repositories: this one (**acw-frontend**) is a single React app containing the public website and the staff ERP, and **[Acw-Backend-](https://github.com/shubham92938/Acw-Backend-)** holds the shared REST API.

| Area | Code | URL | Audience |
|---|---|---|---|
| Public website | `src/site/` | `/`, `/services`, `/contact`, … | Prospective customers (no login) |
| Private construction ERP | `src/erp/` | `/erp/...` (sign-in at `/erp/login`) | Owner and staff only |
| REST API | separate repo [Acw-Backend-](https://github.com/shubham92938/Acw-Backend-) | `/api/v1/...` (proxied) | Both areas |

In development, the app runs on port 5173 and the API on port 4000.

Customers never get a portal or login. The public website shows only content the owner explicitly publishes (services, approved portfolio projects, design ideas, catalogue items marked public, consented testimonials). Enquiries submitted on the website appear instantly in the ERP enquiry inbox.

## Architecture

```
                ┌─ /        website chunk ─┐
Browser ──► acw-frontend (one Vite/React app)│                          ├──► /api/v1 (Express 5) ──► MongoDB (replica set)
                └─ /erp/... ERP chunk ─────┘          │
                                                     ├──► Object storage (local disk in dev, S3/R2 in prod)
                                                     ├──► WhatsApp Cloud API (official, optional)
                                                     └──► SMTP email (optional)
```

- The app calls **relative** `/api/...` URLs. In development Vite proxies them; in production a reverse proxy (or the same domain) routes `/api` to the API.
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
├── index.html, vite.config.js, package.json   one app, one install, one build
├── render.yaml            Render static-site blueprint (rewrites /api → backend, SPA fallback)
├── public/                favicon, robots.txt (disallows /erp)
├── src/
│   ├── main.jsx           picks the area from the URL; each area is a lazy chunk
│   ├── areas.js           ERP_BASE = "/erp"
│   ├── index.css          shared Tailwind theme (brand colours, fonts)
│   ├── site/              public website (pages, layout, enquiry forms)  — alias @site
│   └── erp/               staff ERP (shell, auth, features)              — alias @erp
└── docs/                  this documentation
```

## Design references and branding

The Google Drive folder supplied 103 UI screens and an architecture document (both branded "BuildCore"). They were analysed for layout and component patterns only; every screen is rebranded **ACW — Ajay Construction Works**, and the colour palette follows the project specification (primary `#174C3C`). Sample names, phone numbers, statistics and testimonials in the references are **not** reproduced — the site shows only data entered in the ERP. See `docs/UI_MAPPING.md` for the screen-by-screen mapping and the screens designed from scratch because they were missing.

## How the two areas share one app

- `src/main.jsx` checks the URL once at load. `/erp/...` renders the ERP (its own router with `basename: "/erp"`), and everything else renders the website. Each area is a separate lazy chunk, so website visitors never download ERP code, charts or the drawing viewer.
- Moving between the areas (the footer **Staff login** link, or **View public website** in the ERP account menu) is a normal page load.
- `/login`, `/admin` and `/dashboard` are shortcuts to the ERP sign-in or dashboard.
- The ERP is kept out of search engines: `robots.txt` disallows `/erp`, the ERP adds a `noindex` meta tag, and `render.yaml` sends `X-Robots-Tag`.
- Set the backend's `ERP_BASE_URL` to `https://<your-domain>/erp`. Password-reset and invitation emails then link to `/erp/reset-password` and `/erp/accept-invite`.
