# Deployment

## Repositories

| Repo | Contents |
|---|---|
| **acw-frontend** (this repo) | `public-website/` and `private-erp/` (Vite + React) |
| **[Acw-Backend-](https://github.com/shubham92938/Acw-Backend-)** | REST API (Express 5 + MongoDB). Its setup, environment, seeding, tests, restore and API/schema docs are there. |

## Requirements

- Node.js 20+ and npm 10+.
- A running ACW API (see the backend repo). Production needs a MongoDB replica set and an S3/R2 bucket.

## Local development

```bash
# 1. API — in a checkout of the backend repo
npm install && cp .env.example .env    # set JWT_ACCESS_SECRET, OWNER_* (or USE_DEV_DB_SHIM=true for local work)
npm run seed && npm run dev            # http://localhost:4000/api/v1

# 2. Frontends — in this repo
npm install
npm run dev:web                        # http://localhost:5173  (proxies /api)
npm run dev:erp                        # http://localhost:5174  (proxies /api)
```

The browser only ever calls relative `/api/...` URLs. Both Vite configs proxy them to `VITE_API_PROXY` (default `http://localhost:4000`). Set it if the API runs elsewhere, for example `VITE_API_PROXY=http://192.168.1.20:4000 npm run dev:erp`.

## Production topology

```
https://www.example.com  → public-website/dist (static)   ┐
https://erp.example.com  → private-erp/dist   (static)   ├─ reverse proxy routes /api/* → ACW API :4000
                                                          ┘
```

Keep the frontends and the API under the same parent domain, routing `/api/*` through the reverse proxy. That keeps the HTTP-only auth cookies first-party. Example Nginx location for each site:

```nginx
location /api/ { proxy_pass http://127.0.0.1:4000; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
location / { try_files $uri /index.html; }
```

### Steps

1. Deploy and seed the API from the backend repo. Set `CORS_ORIGINS`, `ERP_BASE_URL` and `PUBLIC_SITE_BASE_URL` to the two frontend origins.
2. In this repo: `npm ci && npm run build`.
3. Deploy `public-website/dist` and `private-erp/dist` as static sites with SPA fallback, behind the reverse proxy above.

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
