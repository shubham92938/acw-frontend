# Deployment

## Repositories

| Repo | Contents |
|---|---|
| **acw-frontend** (this repo) | One Vite + React app: the public website (`/`) and the staff ERP (`/erp`) |
| **[Acw-Backend-](https://github.com/shubham92938/Acw-Backend-)** | REST API (Express 5 + MongoDB). Its setup, environment, seeding, tests and API/schema docs are there. |

## Local development

```bash
# 1. API — in a checkout of the backend repo
npm install && cp .env.example .env    # set JWT_ACCESS_SECRET, OWNER_* (or USE_DEV_DB_SHIM=true for local work)
npm run seed && npm run dev            # http://localhost:4000/api/v1

# 2. Frontend — in this repo
npm install
npm run dev                            # website http://localhost:5173 · ERP http://localhost:5173/erp
```

The browser only calls relative `/api/...` URLs, and the Vite dev server proxies them to `VITE_API_PROXY` (default `http://localhost:4000`).

## Deploying on Render (recommended setup)

You need two Render services: the **backend** (a Web Service from the backend repo) and **this frontend** (one Static Site).

### 1. Backend (Web Service, from Acw-Backend-)
- Build `npm ci --omit=dev`; start `node src/server.js`; health check `/api/v1/health`.
- Environment variables:
  - `NODE_ENV=production`, `MONGODB_URI` (MongoDB Atlas), `JWT_ACCESS_SECRET`, `COOKIE_SECURE=true`.
  - Your frontend URL in three variables: `CORS_ORIGINS=https://<frontend-domain>`, `PUBLIC_SITE_BASE_URL=https://<frontend-domain>` and `ERP_BASE_URL=https://<frontend-domain>/erp`.
  - Storage: `STORAGE_DRIVER=s3` with the `S3_*` variables. Render's disk is temporary, so uploads need R2 or S3.
- Run `npm run seed` once (Render Shell) to create the owner account from `OWNER_*`.

### 2. Frontend (Static Site, from this repo)
- With the Blueprint: edit [`render.yaml`](../render.yaml), replace `YOUR-BACKEND-SERVICE` with the backend's URL, then choose **New → Blueprint** in Render.
- Or set it up manually as **New → Static Site**:
  - Build command: `npm ci && npm run build`
  - Publish directory: `dist`
  - **Redirects/Rewrites**, in this order:
    1. `/api/*` → `https://<backend>.onrender.com/api/*`, action **Rewrite**
    2. `/*` → `/index.html`, action **Rewrite**

The `/api/*` rewrite keeps API calls on the frontend's own domain, so the HTTP-only login cookies are first-party. The `/*` rewrite lets direct links such as `/services` or `/erp/projects` load the app.

> **Check after the first deploy:** sign in at `/erp/login`. Then open the browser's dev tools (Application → Cookies) and confirm the `acw_at` and `acw_rt` cookies were set for your frontend domain. If the ERP keeps returning to the login page, the `/api/*` rewrite is not forwarding requests to the backend correctly. Check its order (it must come first) and the backend URL.

## Other hosts (Nginx, etc.)

Serve `dist/` with an SPA fallback and forward `/api/` to the API:

```nginx
location /api/ { proxy_pass http://127.0.0.1:4000; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
location / { try_files $uri /index.html; }
```

## WhatsApp Cloud API

1. Create a Meta app with WhatsApp, add a phone number, generate a permanent system-user token.
2. Create and get approval for templates named as in ERP → Communication → Templates (`invoice_issued`, `payment_reminder`, `payment_receipt`, `quotation_shared`, `site_update`, `site_visit_scheduled`) with a document header where PDFs are attached.
3. Set `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
4. Webhook URL: `https://erp.example.com/api/v1/webhooks/whatsapp` (subscribe to `messages`) — delivery/read statuses update the logs.

## Backups and restore

- **Database:** use MongoDB Atlas continuous backups or `mongodump` on a schedule. The ERP's Backup Centre additionally produces logical EJSON backups (stored privately) for portability.
- **Files:** enable bucket versioning/replication on R2/S3; file binaries are not inside the EJSON backup.
- **Restore (destructive, CLI only, run in the backend repo):**
  ```bash
  npm run restore -- ./acw-backup.json            # dry run, prints counts
  npm run restore -- ./acw-backup.json --confirm  # replaces collections
  ```
  Password hashes are never in backups — existing users keep their current hash; others must use "Forgot password". All sessions are signed out after a restore.
