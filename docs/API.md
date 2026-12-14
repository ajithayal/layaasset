# API

All routes use /api/v1. GET /health checks database connectivity. POST /auth/login accepts email and password and sets an HTTP-only cookie. GET /auth/me reads the active identity. POST /auth/logout revokes it.

GET /dashboard returns organization counts grouped by status. GET /assets lists the latest 500 assets. POST /assets registers an asset using name, category and optional location and serial. GET /assets/:id/history returns the most recent 200 entries. POST /assets/:id/transition requires expected status, target status and reason. Checkout also requires a same-organization assignee email. Write endpoints require the configured origin. Inventory writes require administrator access.
## Physical Asset Audit

GET /audits lists scheduled audits. POST /audits takes name, ISO scheduledFor date, auditor email, and an optional exact inventory location. GET /audits/:id returns the original inventory snapshot and recorded findings. POST /audits/:id/finding records one observation per tag by the assigned auditor. POST /audits/:id/correction records a distinct administrator's decision without overwriting the finding. POST /audits/:id/complete requires all items checked and all discrepancies approved. Completed audits are read-only. All routes use the current organization's administrator permission.

## Employee equipment and invoice records

GET/POST /employees lists and registers employee master records for equipment administrators. GET/POST /equipment/requests returns scoped requests and registers laptop issue, replacement or return. POST /equipment/requests/:id/action records approval, reservation, preparation, inspection, authenticated acknowledgement, or cancellation. An employee can read only requests where they are the recipient, reporting manager, or creator. GET/POST /invoices manages the organization-scoped register for authorized invoice users. Monetary fields use integer hundredths of the specified currency. Registration validates that all linked tags belong to the current organization.

## Operational workspaces

GET /modules/:id returns a register, an authoritative read-only projection, or a planned workspace summary. Register list requests accept zero-based page and archived=0 or 1. POST /modules/:id accepts create, update, archive and restore commands. Updates require the current revision and reject stale writes. Each mutation validates scope and records an append-only change in the same MongoDB transaction. These endpoints require features.read and writes also require the configured browser origin.

## Asset profiles

The profile API is available under `/api` and `/api/v1/profile`. The Phase 1 inventory API continues to serve its existing response format. All profile calls require the session cookie. Mutations also require the configured Origin. Company and site headers narrow the authorized scope.

- `GET /asset-categories` returns category definitions, common form sections, label settings and available supplier, software and license references. Administrators manage categories with `POST /asset-categories` and label settings with `POST /settings` under the versioned profile prefix.
- `GET /assets` accepts q, category, status, sort, draft and a zero-based page. Pages contain up to 50 assets. `POST /assets/check` checks identifying fields. `POST /assets` and `PATCH /assets/:id` save the registration fields and validated details. Updates include the last observed version.
- `GET /assets/:id` loads a profile by asset ID or MongoDB ID. Assign, return, replace, transfer, status, dispose, approve-disposal, reject-disposal, ticket and delete are POST actions under this path. Disposal requires separate request and decision actors.
- QR generation uses `POST /assets/:id/qr`. Formats are served by `qr.svg` and `qr.png`. `POST /assets/scan` validates the full revision-specific URL. `POST /assets/labels/print` returns a PDF for up to 100 selected IDs. A preview passes record=false. Print counts measure requests issued to the browser.
- `POST /assets/:id/attachments` accepts a filename and base64 PDF, PNG or JPEG up to 5 MB. `GET /assets/:id/attachments/:doc` verifies both the document and its owning asset.
- `GET /assets/:id/history` accepts action, from, to, q and page. Profile exports are served at `/assets/:id/export/pdf` and `/assets/:id/export/xlsx`.
- `POST /assets/import` accepts a CSV or XLSX file as a name and base64 data. Each row uses the registration validator and commits independently. Results identify the source row and the saved ID or validation error.
