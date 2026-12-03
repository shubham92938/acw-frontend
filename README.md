# ACW — Ajay Construction Works

Public website, private construction ERP and shared backend in one repository.

| Folder | What it is |
|---|---|
| [`public-website/`](public-website) | Marketing website — services, portfolio, house designs, materials catalogue, contact and quote forms (React + Vite) |
| [`private-erp/`](private-erp) | Staff-only construction ERP — projects, designs, materials, site operations, billing, payments, reports (React + Vite) |
| [`backend/`](backend) | Shared REST API — Express 5 + MongoDB/Mongoose, cookie-based auth, RBAC |
| [`docs/`](docs) | Overview, requirements, API, schema, security, deployment, progress |

## Quick start

```bash
npm install
cp backend/.env.example backend/.env    # set JWT_ACCESS_SECRET, OWNER_EMAIL, OWNER_PASSWORD, MONGODB_URI
npm run seed
npm run dev:api     # API      → http://localhost:4000/api/v1
npm run dev:web     # Website  → http://localhost:5173
npm run dev:erp     # ERP      → http://localhost:5174
npm test            # backend integration tests
```

No MongoDB locally? Set `USE_DEV_DB_SHIM=true` and leave `MONGODB_URI` empty to use the **development-only** in-memory shim. Production requires a MongoDB replica set (transactions).

See [`docs/PROJECT_OVERVIEW.md`](docs/PROJECT_OVERVIEW.md) and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Principles

- JavaScript only (`.js` / `.jsx`), stack as specified in [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md).
- No inventory management; materials are tracked as catalogue → project plan → actual site supply.
- No fabricated data or integrations — unconfigured WhatsApp/email/storage show "configuration required".
- Authentication via HTTP-only cookies; permissions and financial calculations enforced on the server.
