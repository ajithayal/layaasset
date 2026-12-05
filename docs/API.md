# API

All routes use /api/v1. GET /health checks database connectivity. POST /auth/login accepts email and password and sets an HTTP-only cookie. GET /auth/me reads the active identity. POST /auth/logout revokes it.

GET /dashboard returns organization counts grouped by status. GET /assets lists the latest 500 assets. POST /assets registers an asset using name, category and optional location and serial. GET /assets/:id/history returns the most recent 200 entries. POST /assets/:id/transition requires expected status, target status and reason. Checkout also requires a same-organization assignee email. Write endpoints require the configured origin. Inventory writes require administrator access.
