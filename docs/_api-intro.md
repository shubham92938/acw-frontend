## Conventions

- **Base URL:** `/api/v1`. Browsers always call relative URLs; dev servers proxy `/api` to the API (port 4000).
- **Envelope:** success `{ "success": true, "data": …, "meta"?: { page, limit, total } }`; error `{ "success": false, "error": { "message", "code", "details"? } }`.
- **Auth:** HTTP-only cookies — `acw_at` (JWT access, 15 min) and `acw_rt` (opaque refresh, 7 days, path `/api/v1/auth`, rotated on use; reuse revokes all sessions). No tokens in JS-readable storage.
- **CSRF:** double-submit. `GET /auth/csrf` sets a readable `acw_csrf` cookie; send its value as `X-CSRF-Token` on every non-GET request. `/public/*` and `/webhooks/*` are exempt.
- **Access column:** `public` (no login), `session` (any signed-in user), `owner`, or the permission(s) required (`module:action`; any one listed is sufficient). Project-scoped roles (Site Supervisor, Employee, Designer) are additionally limited to assigned projects inside the controllers.
- **Money:** request bodies accept rupee strings/numbers (`"1250.50"`); responses return integer **paise**. Quantities return as milli-units (`*Milli`), percentages as basis points (`*Bp`).
- **Lists:** `?page=&limit=&search=&sort=` plus module filters. Many reports accept `?format=csv`; PDF routes accept `?download=1`.
- **Idempotency:** `POST /payments` honours an `Idempotency-Key` header; a replay returns the original payment with `idempotentReplay: true`.
- **Uploads:** `multipart/form-data`; file type is verified by content sniffing (images, PDF, office docs, DWG where allowed), size-limited, stored privately (local disk in dev, S3/R2 in production) and served only through permission-checked routes.

## Common error codes

`VALIDATION_ERROR` (422), `UNAUTHENTICATED` / `SESSION_EXPIRED` / `SESSION_REVOKED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` / `POSSIBLE_DUPLICATE` / `ALREADY_CONVERTED` / `ALREADY_BILLED` / `HAS_PAYMENTS` (409), `ACCOUNT_LOCKED` (423), `INVALID_TRANSITION` / `IMMUTABLE` / `NOT_APPROVED` (400), `OVER_ALLOCATION` (422), `CSRF_FAILED` (403), `NOT_CONFIGURED` (integration credentials missing), rate limits (429).
