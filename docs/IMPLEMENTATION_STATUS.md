# Implementation status

## Implemented on develop

- New MIT-licensed monorepo with the original upstream history of the LayaAsset repository.
- Local NestJS/Fastify, MongoDB replica set, Next.js/MUI and Nginx stack.
- Administrator provisioning, login, logout, expiring sessions, live dashboard, asset registration, search, detail and transactional lifecycle events.
- CI definitions for type checking, tests, dependency audit and container validation.

The [functional specification](FUNCTIONAL_SPEC.md) defines the full navigation and phased workflow scope.

- Physical Asset Audit schedules, assigned auditor views, inventory snapshots, findings, separate corrective approval, completion, read-only history, and CSV reports.

See [feature acceptance](FEATURE_ACCEPTANCE.md) for the 132-submenu inventory.

- Enterprise sidebar with 17 groups, 133 submenu routes, role-based visibility, breadcrumbs, menu search, a mobile drawer, and saved theme and compact-mode preferences.
- Planned features have administrator-only status pages. Existing dashboards, inventory, and audits use their live APIs.

## Employee equipment and invoices

- Invoice Management replaces procurement navigation. Invoice registration calculates taxable value and tax, stores supplier and company references, links multiple assets, and supports searchable registers and grouped currency totals.
- Employee registration links pre-provisioned organization accounts and their reporting manager. Laptop requests have distinct manager and IT approval, inventory reservation, technician preparation, authenticated acknowledgement, and recorded transitions. Replacement returns the old laptop and assigns the new one in one transaction.
- Accessory issue and return use durable per-assignment checklists. The workflow rejects closure when recorded accessories remain outstanding. It does not operate a stock ledger.
- Return destinations currently include available, maintenance and retired. Pending inspection is handled as a workflow stage rather than an inventory status.
- Invoice document upload and PDF/Excel reports, independently managed suppliers, full employee profiles and updates, serialized accessory stock, configurable checklist and approval rules, and the remaining request types are pending.

## Pending

Asset editing and transfer, complete catalog and organization administration, software, accessories and stock, infrastructure, maintenance, support, approval engine, audit camera scanning and organizational master data, report formats, labels, migration, OIDC, Redis, BullMQ, Socket.IO, notifications, backup and restore, setup wizard, runtime branding settings, and approved staging and production deployment.

Production acceptance is pending. This navigation phase publishes route availability and readiness, while the feature acceptance matrix describes remaining business workflows.
