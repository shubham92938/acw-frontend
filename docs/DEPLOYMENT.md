# Deployment

## Requirements

- Node.js 20+ and npm 10+.
- **MongoDB replica set** (MongoDB Atlas, or self-hosted with `--replSet rs0`) — transactions are required.
- S3-compatible private bucket (Cloudflare R2 recommended) for uploads in production.
- Optional: SMTP account, WhatsApp Business Cloud API app, Google OAuth client.

## Local development

```bash
npm install                       # installs all workspaces
cp backend/.env.example backend/.env
# Either point MONGODB_URI at a replica set, or for quick local work:
#   USE_DEV_DB_SHIM=true and MONGODB_URI=   (dev-only in-memory shim, persisted to backend/.dev-data)
# Set JWT_ACCESS_SECRET and OWNER_EMAIL / OWNER_PASSWORD
npm run seed                      # roles, settings, templates, public content, owner
npm run seed -w @acw/backend -- --demo   # optional sample staff + sample catalogue (dev only)
npm run dev:api                   # http://localhost:4000/api/v1
npm run dev:web                   # http://localhost:5173  (proxies /api)
npm run dev:erp                   # http://localhost:5174  (proxies /api)
npm test                          # backend integration tests
```

> The MongoDB **dev shim** (`backend/src/dev/mongo-shim`) exists only so the project can run and be tested where MongoDB is unavailable. It implements a subset of the wire protocol, has no real durability or concurrency guarantees and is ignored when `NODE_ENV=production`.

## Production topology

```
https://www.example.com  → public-website/dist (static)   ┐
https://erp.example.com  → private-erp/dist   (static)   ├─ reverse proxy routes /api/* → Node API :4000
                                                          ┘
```

Serving both frontends and the API under the same parent domain keeps cookies first-party. Example Nginx location for each site:

```nginx
location /api/ { proxy_pass http://127.0.0.1:4000; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
location / { try_files $uri /index.html; }
```

`trust proxy` is enabled in the API so rate limits and secure cookies see the real client.

### Steps

1. `npm ci`
2. Configure `backend/.env` (see `.env.example`): `NODE_ENV=production`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `COOKIE_SECURE=true`, `CORS_ORIGINS`, `ERP_BASE_URL`, `PUBLIC_SITE_BASE_URL`, `STORAGE_DRIVER=s3` + `S3_*`, optional `SMTP_*`, `WHATSAPP_*`, `GOOGLE_CLIENT_ID`.
3. `npm run seed` once (creates owner from `OWNER_*`; remove `OWNER_PASSWORD` from the environment afterwards).
4. `npm run build` → deploy `public-website/dist` and `private-erp/dist` as static sites with SPA fallback.
5. Run the API with a process manager: `NODE_ENV=production node backend/src/server.js` (systemd, PM2 or a container). Health check: `GET /api/v1/health`.

## WhatsApp Cloud API

1. Create a Meta app with WhatsApp, add a phone number, generate a permanent system-user token.
2. Create and get approval for templates named as in ERP → Communication → Templates (`invoice_issued`, `payment_reminder`, `payment_receipt`, `quotation_shared`, `site_update`, `site_visit_scheduled`) with a document header where PDFs are attached.
3. Set `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
4. Webhook URL: `https://erp.example.com/api/v1/webhooks/whatsapp` (subscribe to `messages`) — delivery/read statuses update the logs.

## Backups and restore

- **Database:** use MongoDB Atlas continuous backups or `mongodump` on a schedule. The ERP's Backup Centre additionally produces logical EJSON backups (stored privately) for portability.
- **Files:** enable bucket versioning/replication on R2/S3; file binaries are not inside the EJSON backup.
- **Restore (destructive, CLI only):**
  ```bash
  npm run restore -w @acw/backend -- ./acw-backup.json            # dry run, prints counts
  npm run restore -w @acw/backend -- ./acw-backup.json --confirm  # replaces collections
  ```
  Password hashes are never in backups — existing users keep their current hash; others must use "Forgot password". All sessions are signed out after a restore.
