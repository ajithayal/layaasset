# Implementation status

## Enterprise operations branch • 15 December 2026

The [enterprise report](ENTERPRISE.md) tracks scope, role grants, migration, deployment and acceptance results. This is a private integration build. Keep the CRM, employee app and licensing additions off production until the open release gates are addressed.

## Presentation update

The frontend uses a compact light and dark workspace with expandable permission-filtered navigation, responsive search and scope controls, asset charts, inventory cards, tables and forms. Dashboard bars use the loaded inventory. The status ring and total use the existing dashboard aggregation. The control above the bars switches between category, location and site. The design update builds on the asset-profile branch.

The 26 main destinations and 150 navigation paths overlap. Route rendering checks include the existing planned workspaces. Their implementation status is tracked separately from presentation coverage.

## Implemented on develop

- New MIT-licensed monorepo with the original upstream history of the LayaAsset repository.
- Local NestJS/Fastify, MongoDB replica set, Next.js/MUI and Nginx stack.
- Administrator provisioning, login, logout, expiring sessions, live dashboard, asset registration, search, detail and transactional lifecycle events.
- CI definitions for type checking, tests, dependency audit and container validation.

The [functional specification](FUNCTIONAL_SPEC.md) defines the full navigation and phased workflow scope.

- Physical Asset Audit schedules, assigned auditor views, inventory snapshots, findings, separate corrective approval, completion, read-only history, and CSV reports.

See [feature acceptance](FEATURE_ACCEPTANCE.md) for the 133-submenu inventory.

- Enterprise sidebar with 17 groups, 133 submenu routes, role-based visibility, breadcrumbs, menu search, a mobile drawer, and saved theme and compact-mode preferences.
- Planned features have administrator-only status pages. Existing dashboards, inventory, and audits use their live APIs.

## Employee equipment and invoices

- Invoice Management replaces procurement navigation. Invoice registration calculates taxable value and tax, stores supplier and company references, links multiple assets, and supports searchable registers and grouped currency totals.
- Employee registration links pre-provisioned organization accounts and their reporting manager. Laptop requests have distinct manager and IT approval, inventory reservation, technician preparation, authenticated acknowledgement, and recorded transitions. Replacement returns the old laptop and assigns the new one in one transaction.
- Accessory issue and return use durable per-assignment checklists. The workflow rejects closure when recorded accessories remain outstanding. It does not operate a stock ledger.
- Return destinations currently include available, maintenance and retired. Pending inspection is handled as a workflow stage rather than an inventory status.
- Invoice document upload and PDF/Excel reports, independently managed suppliers, full employee profiles and updates, serialized accessory stock, configurable checklist and approval rules, and the remaining request types are pending.

## Shared interface redesign

- All registered routes share a centralized palette, shell, light/dark/system modes, responsive drawer, common Material UI overrides, and explicit readiness states. Shared motion includes content reveals, contextual drawers, and post-action feedback.
- Inventory offers card and list views, scoped search, filters, export and detail tabs. Dashboard summaries use the existing asset, equipment-request and invoice APIs. Invoice records and equipment workflows use the same design system, with detail dialogs, progress, comparison and decision history.
- Company/site/manufacturer filters and detailed replacement hardware fields require data the current APIs do not expose. Employee profiles, stock accounting, secure documents and production notifications remain pending.

## Workspace page and data layer

All 108 former readiness placeholders now have route-specific workspace designs. Fifty-two views use validated MongoDB registers (including inactive administrative drafts). Thirty-four show read-only data or application metadata. Twenty-two identify the prerequisites for features that still lack safe workflow or service operations. The registry preserves the existing administrator-only permission boundary for these pages.

The database adds indexed module records and append-only change events. Register writes validate record fields and asset references, enforce organization and register boundaries, and commit the record with its audit entry. Records may be archived and restored, and stale versions cannot overwrite a newer edit.

## Pending

Asset editing and transfer, complete catalog and organization administration, software, accessories and stock, infrastructure, maintenance, support, approval engine, audit camera scanning and organizational master data, report formats, labels, migration, OIDC, Redis, BullMQ, Socket.IO, notifications, backup and restore, setup wizard, runtime branding settings, and approved staging and production deployment.

Production acceptance is pending. This navigation phase publishes route availability and readiness, while the feature acceptance matrix describes remaining business workflows.

## Phase 1 main navigation

The visible sidebar has 26 top-level entries and eight visual headings. Previous deep links remain available. The shell uses the signed-in account permissions, company/site selection, and a per-account rail preference. The seven prototype destinations now use application records. Maintenance uses work order revisions, approvals retain their existing decision rules, and asset allocation uses the audited lifecycle endpoint. Reports support an inventory JSON snapshot, CSV exports, and an atomic asset CSV import.

## Phase 2 asset workflows

Asset Management now opens a full registration form and deep-linked profiles. The catalog retains its quick view. Profiles include twelve tabs, a searchable audit timeline, document handling, and PDF and Excel exports. ID numbering, category fields and label defaults are configurable under System Administration. QR Code & Barcode Management opens the scanner. Mobile camera access requires a browser with camera permission and a secure context such as HTTPS or localhost.

Existing seats and maintenance records are referenced from the corresponding registers. The profile includes work orders and service tickets linked by asset tag. Physical printer output depends on the installed printer and driver. The local deployment uses authenticated scan views.
