# API

All routes use /api/v1. GET /health checks database connectivity. POST /auth/login accepts email and password and sets an HTTP-only cookie. GET /auth/me reads the active identity. POST /auth/logout revokes it.

GET /dashboard returns organization counts grouped by status. GET /assets lists the latest 500 assets. POST /assets registers an asset using name, category and optional location and serial. GET /assets/:id/history returns the most recent 200 entries. POST /assets/:id/transition requires expected status, target status and reason. Checkout also requires a same-organization assignee email. Write endpoints require the configured origin. Inventory writes require administrator access.
## Physical Asset Audit

GET /audits lists scheduled audits. POST /audits takes name, ISO scheduledFor date, auditor email, and an optional exact inventory location. GET /audits/:id returns the original inventory snapshot and recorded findings. POST /audits/:id/finding records one observation per tag by the assigned auditor. POST /audits/:id/correction records a distinct administrator's decision without overwriting the finding. POST /audits/:id/complete requires all items checked and all discrepancies approved. Completed audits are read-only. All routes use the current organization's administrator permission.

## Employee equipment and invoice records

GET/POST /employees lists and registers employee master records for equipment administrators. GET/POST /equipment/requests returns scoped requests and registers laptop issue, replacement or return. POST /equipment/requests/:id/action records approval, reservation, preparation, inspection, authenticated acknowledgement, or cancellation. An employee can read only requests where they are the recipient, reporting manager, or creator. GET/POST /invoices manages the organization-scoped register for authorized invoice users. Monetary fields use integer hundredths of the specified currency. Registration validates that all linked tags belong to the current organization.
