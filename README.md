# ACW — Ajay Construction Works

Frontends for ACW: the public website and the private construction ERP. The REST API lives in a separate repository, **[Acw-Backend-](https://github.com/shubham92938/Acw-Backend-)**.

| Folder | What it is |
|---|---|
| [`public-website/`](public-website) | Marketing website — services, portfolio, house designs, materials catalogue, contact and quote forms (React + Vite) |
| [`private-erp/`](private-erp) | Staff-only construction ERP — projects, designs, materials, site operations, billing, payments, reports (React + Vite) |
| [`docs/`](docs) | Overview, requirements, UI mapping, security, deployment, progress. API and database docs are in the [backend repo](https://github.com/shubham92938/Acw-Backend-/tree/main/docs). |

## Quick start

Start the API first. Follow the [backend README](https://github.com/shubham92938/Acw-Backend-#quick-start); it serves `http://localhost:4000/api/v1`. Then:

```bash
npm install
npm run dev:web     # Website  → http://localhost:5173
npm run dev:erp     # ERP      → http://localhost:5174
npm run build       # production builds of both apps
```

Both dev servers proxy `/api` to `VITE_API_PROXY` (default `http://localhost:4000`), so the browser only calls relative URLs and cookies stay first-party.

See [`docs/PROJECT_OVERVIEW.md`](docs/PROJECT_OVERVIEW.md) and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Principles

- JavaScript only (`.js` / `.jsx`), stack as specified in [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md).
- No inventory management; materials are tracked as catalogue → project plan → actual site supply.
- No fabricated data or integrations — unconfigured WhatsApp/email/storage show "configuration required".
- Authentication via HTTP-only cookies; permissions and financial calculations enforced on the server.
