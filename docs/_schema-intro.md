## Principles

- **MongoDB + Mongoose**, strict schemas, timestamps on every collection. Multi-document financial operations (invoice issue, payment allocation/void, credit notes, labour payments, supply billing) run inside **transactions** (`withTransaction`), so production MongoDB must be a replica set (Atlas or self-hosted `rs0`).
- **Money** is stored as integer **paise** (`Number`, always whole). Rupee inputs are converted with half-up rounding using BigInt maths in `utils/money.js`. Quantities are stored in **milli-units** (`*Milli`, e.g. 12.5 bags → 12500) and percentages in **basis points** (`*Bp`, 18% → 1800).
- **Snapshots:** estimates, invoices, plans and payments copy the customer/material/company details and rates that applied at the time, so later catalogue or profile edits never change historical documents.
- **Immutability:** issued invoices, credit notes, receipts and approved design versions are never edited; corrections are made through credit notes, voids (with reason and reversal entries) or new versions.
- **Numbering:** human-readable numbers (`MAT-INV-2026-001`, `RCP-2026-0001`, `ENQ-2026-0001` …) come from the atomic `Counter` collection; drafts never consume a number.
- **No inventory:** materials are a rate catalogue + project plan + actual site supply. There are no stock, warehouse, reorder, valuation or transfer collections.
- **Audit:** sensitive actions write `AuditLog` entries (actor, action, entity, before/after summary, IP hash).
- **Secrets:** password hashes (`select: false`), refresh-token hashes, reset/invite token hashes — never returned by the API or included in exports/backups.
