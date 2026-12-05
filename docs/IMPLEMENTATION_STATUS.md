# Implementation status

## Implemented on develop

- New MIT-licensed monorepo with the original upstream history of the LayaAsset repository.
- Local NestJS/Fastify, MongoDB replica set, Next.js/MUI and Nginx stack.
- Administrator provisioning, login, logout, expiring sessions, live dashboard, asset registration, search, detail and transactional lifecycle events.
- CI definitions for type checking, tests, dependency audit and container validation.

The [functional specification](FUNCTIONAL_SPEC.md) defines the full navigation and phased workflow scope.

- Physical Asset Audit schedules, assigned auditor views, inventory snapshots, findings, separate corrective approval, completion, read-only history, and CSV reports.

See [feature acceptance](FEATURE_ACCEPTANCE.md) for the 132-submenu inventory.

- Enterprise sidebar with 17 groups, 132 submenu routes, role-based visibility, breadcrumbs, menu search, a mobile drawer, and saved theme and compact-mode preferences.
- Planned features have administrator-only status pages. Existing dashboards, inventory, and audits use their live APIs.

## Pending

Asset editing and transfer, complete catalog and organization administration, software, accessories and stock, procurement, infrastructure, maintenance, support, approval engine, audit camera scanning and organizational master data, report formats, labels, migration, OIDC, Redis, BullMQ, Socket.IO, notifications, backup and restore, setup wizard, runtime branding settings, and approved staging and production deployment.

Production acceptance is pending. This navigation phase publishes route availability and readiness, while the feature acceptance matrix describes remaining business workflows.
