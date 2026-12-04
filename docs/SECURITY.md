# Security

## Authentication

- Passwords hashed with **Argon2id**; policy: 10–128 characters containing letters and numbers.
- **Lockout:** 5 consecutive failures lock the account for 15 minutes (HTTP 423). Generic "invalid credentials" messages avoid user enumeration; forgot-password always returns the same response.
- **Tokens:** `acw_at` JWT access token (15 min, HS256, includes session id) and `acw_rt` opaque refresh token (7 days, only its SHA-256 hash is stored). Both are `HttpOnly`, `SameSite=Lax`, `Secure` in production; the refresh cookie is path-scoped to `/api/v1/auth`.
- **Rotation & reuse detection:** every refresh rotates the token while keeping the session's absolute expiry. Presenting an old refresh token revokes all of that user's sessions.
- **Sessions** are listed in Settings → Security with device/IP hints; users can revoke one or all other sessions. Deactivating a user or changing their password revokes sessions.
- **Google sign-in** (optional) is restricted to the owner account and verified server-side with `google-auth-library` against `GOOGLE_CLIENT_ID`.
- Reset and invitation tokens are random 32-byte values, stored hashed, single-use and time-limited.

## Request protection

- **CSRF:** double-submit token (`acw_csrf` cookie ↔ `X-CSRF-Token` header) on every state-changing authenticated request; rotated on login.
- **CORS:** explicit origin allowlist (`CORS_ORIGINS`) with credentials.
- **Helmet** security headers; JSON body limit; `X-Content-Type-Options: nosniff` on file responses.
- **Rate limits:** API 600/min/IP, auth endpoints 30 per 15 min, public forms 10 per hour; public forms also use a honeypot field, minimum fill time and duplicate-submission guard.
- **Validation:** every write is validated with Zod; Mongoose strict mode drops unknown fields; ObjectIds are validated before queries; regex search input is escaped.

## Authorisation

- Permission strings `module:action` checked by `requirePermission` middleware on every ERP route; the owner role holds `*`. Custom roles can only be granted permissions that exist (wildcards are stripped).
- **Project scoping:** roles without `projects:view_all` (Site Supervisor, Employee, Designer by default) only see projects they are assigned to, enforced in queries and on every project-linked record.
- **Financial data** (budgets, invoices, payments, ledger, profitability, internal DPR costs) requires explicit finance permissions; project responses omit financials otherwise.
- Sensitive operations need approval permissions: issuing/cancelling invoices, voiding payments, approving designs, completing stages, approving expenses/DPRs, editing finalised material plans.
- Destructive restore is CLI-only. Backups and exports exclude password hashes, token hashes, storage keys and IP hashes.

## Files

- Uploads are content-sniffed (`file-type`), extension-checked against an allowlist, size-limited and renamed to random storage keys. SVG/HTML are never accepted.
- Private files are served only through `/api/v1/files/:id` after permission checks (module permission + project access). Only files explicitly marked public (website images) are served by `/api/v1/public/files/:id`, and only if they are images.

## Data integrity

- Money in integer paise with BigInt half-up rounding; totals recomputed on the server — client-submitted totals are ignored.
- Transactions for multi-document financial operations; atomic counters for document numbers; invoice issue marks linked supplies/change requests as billed in the same transaction (double-billing guard).
- Issued invoices, receipts and credit notes are immutable; corrections use credit notes or voids with reasons and reversal ledger entries.
- **Audit log** of logins, role/permission changes, settings, approvals, financial actions, exports and backups.

## Integrations

- WhatsApp Cloud API webhook verifies `X-Hub-Signature-256` (HMAC-SHA256 with the app secret, timing-safe compare) on the raw body; verification handshake uses `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
- Without credentials, sends are logged as `not_configured` and shown as such — nothing is reported as sent.

## Operational checklist (production)

- `NODE_ENV=production`, `COOKIE_SECURE=true`, strong random `JWT_ACCESS_SECRET` (≥ 48 bytes), HTTPS everywhere, correct `CORS_ORIGINS`.
- MongoDB replica set with auth and TLS; least-privilege DB user; automated backups.
- Private S3/R2 bucket (no public ACLs), versioning enabled.
- `USE_DEV_DB_SHIM` is ignored in production; never deploy the backend's `.dev-data/`.
- Keep dependencies updated (`npm audit`), rotate secrets if exposed.

## Reporting

Report suspected vulnerabilities privately to the repository owner; do not open public issues containing exploit details.
