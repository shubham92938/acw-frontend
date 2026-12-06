# ACW — Ajay Construction Works

One React app holding both the **public website** and the **staff ERP**. You install once, build once and deploy once. The REST API lives in a separate repository, **[Acw-Backend-](https://github.com/shubham92938/Acw-Backend-)**.

| URL | What it is | Who |
|---|---|---|
| `/`, `/about`, `/services`, `/projects`, `/designs`, `/materials`, `/contact`, `/quote` | Public website | Anyone |
| `/erp/login` (also `/login`) | Staff sign-in | Owner and team |
| `/erp`, `/erp/projects`, `/erp/designs`, … | Construction ERP | Signed-in staff only, by role |

Customers never get accounts. The footer has a small **Staff login** link. After you sign in with your email, the ERP opens.

| Folder | Contents |
|---|---|
| [`src/site/`](src/site) | Public website pages and components |
| [`src/erp/`](src/erp) | ERP: app shell, auth, dashboard, enquiries, customers, projects, designs, materials, … |
| [`src/main.jsx`](src/main.jsx) | Entry point. It loads the website or the ERP (as separate chunks) depending on the URL. |
| [`docs/`](docs) | Overview, requirements, UI mapping, security, deployment, progress. API and database docs are in the [backend repo](https://github.com/shubham92938/Acw-Backend-/tree/main/docs). |

## Quick start

Start the API first. Follow the [backend README](https://github.com/shubham92938/Acw-Backend-#quick-start); it serves `http://localhost:4000/api/v1`. Then:

```bash
npm install
npm run dev         # http://localhost:5173 (website) and http://localhost:5173/erp (ERP)
npm run build       # one production build in dist/
```

The dev server proxies `/api` to `VITE_API_PROXY` (default `http://localhost:4000`), so the browser only calls relative URLs and cookies stay first-party.

**Deploying on Render:** one Static Site. See [`render.yaml`](render.yaml) and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Principles

- JavaScript only (`.js` / `.jsx`), stack as specified in [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md).
- No inventory management; materials are tracked as catalogue → project plan → actual site supply.
- No fabricated data or integrations — unconfigured WhatsApp/email/storage show "configuration required".
- Authentication via HTTP-only cookies; permissions and financial calculations enforced on the server.
