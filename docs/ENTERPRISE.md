# LayaAsset 1.0.0 enterprise integration report

15 December 2026 • Feature branch • Private evaluation only

## Scope and architecture

The existing Next.js inventory workspace, asset profiles, QR codes, equipment, invoice register, role-aware menus and audit APIs remain in place. The previous workspace includes planned pages. Passing the navigation suite means the pages rendered and met its layout checks. It does not certify the workflows behind every page.

The new business workspace uses the existing stack, typography and logo. The [PreAdmin HRMS reference](https://preadmin.dreamstechnologies.com/html/hrms/template-1/index.html) informed the desktop layout. Employee home uses a narrow screen, an attendance clock and a bottom navigation bar. This release serves the employee UI in the browser. No Android or iOS package is distributed.

```mermaid
flowchart TD
  Browser[Admin, employee and portal browsers] --> Nginx
  Nginx --> Next[Next.js and React]
  Nginx --> API[NestJS and Fastify]
  API --> Auth[Session, organization, license, role]
  Auth --> Assets[Existing asset modules]
  Auth --> Ops[Business and attendance services]
  Assets --> DB[(MongoDB replica set)]
  Ops --> DB
  DB --> Worker[Mail queue and expiry worker]
  Worker --> Sandbox[Loopback test transport]
  Worker --> SMTP[Optional server SMTP]
```

## Database and migration

On API or CLI startup initializeEnterprise creates indexes idempotently. Confirm replica set health first. Mongoose users gain optional access state and additional roles. Organization IDs in the reserved org- plus 32 lowercase hexadecimal format require a managed organization. Check for collisions with historic identifiers before rollout. Existing legacy organizations continue on their original login and grants. No legacy data was assigned to new tenants. Explicit ownership mapping, validation and a migration rehearsal are still required to put existing organizations under managed licensing.

| Collection | Responsibility and important constraints |
| --- | --- |
| organizations | Unique org, code and random license ID. Plan label, explicit modules, capacity, current use, revision, expiration, lifecycle and optional attendance fence |
| users, employees, sessions | Existing global unique email, tenant employee ID, account access, password hash and expiring session digest. The same email cannot join multiple organizations |
| invitations | Unique digest, recipient, org and TTL. Explicit expiration check on use. Password change and token consumption share a transaction |
| mail_settings, mail_queue, expiry_notices | Encrypted default credential, encrypted queued payloads, atomic delivery claims and unique reminder day per org and renewal date |
| business | Unique org and reference. Kind, source, recipient, assignment, approval status, integer minor-unit prices, quantity and stock. One non-rejected payroll per employee and pay month |
| workdays | One shift per employee and India-local date. One open shift. Server timestamps for breaks and punches |
| enterprise_audit | Organization, actor, action, target and time. Lifecycle and audit writes use the same transaction |

Tenant-owned API queries derive org from the session. The platform operator can inspect organization metadata, delivery metadata and recent enterprise events across tenants. Organization owners cannot call platform administration. Affected sessions recheck subscription and account state on requests. Organization suspension and revocation also remove sessions. The Assets entitlement covers the existing asset workspace as a bundle. Existing registers, including their finance and service features, have separate legacy permission checks. A new Finance or Service Desk entitlement does not individually govern those legacy registers.

## Operator setup and configuration

1. Install Docker Compose, Node and pnpm as in the repository README. Use a dedicated private Compose project with a Mongo replica set and an ignored environment file. The tested project is layaasset-workflow-test on loopback port 8081. The API container uses MONGODB_URI. Set APP_PORT, APP_ORIGIN, ASSET_ENCRYPTION_KEY and COOKIE_SECURE according to the existing deployment guide. HTTPS requires secure cookies.
2. Set MAIL_ENCRYPTION_KEY to a distinct random 32-byte key in lowercase hex. Keep it and the asset key in a secret manager, backed up separately. Set MAIL_MODE to sandbox only for local loopback tests. The default disabled mode cannot deliver email. Never point a demo or test project at external SMTP.
3. Build with `docker compose --env-file .env.workflow-test -p layaasset-workflow-test up --build -d --wait`. Restart the nginx service after upstream container changes. Verify GET /api/v1/health and the sign-in screen. Do not expose this local configuration to a public network.
4. Provision a separate operator with BOOTSTRAP_ROLE set to platform-admin, an unused BOOTSTRAP_EMAIL, a dedicated non-tenant BOOTSTRAP_ORG and a random BOOTSTRAP_PASSWORD of at least 14 characters. Pass values from the environment with `docker compose exec -T -e BOOTSTRAP_ROLE -e BOOTSTRAP_EMAIL -e BOOTSTRAP_ORG -e BOOTSTRAP_PASSWORD api node apps/api/dist/main.js --create-user`. Use the same Compose project options throughout. Never grant this role to the local legacy administrator.
5. Sign in at / with the operator account and no organization code. Open Mail delivery. The only credential input is Mail Password. Save it, verify the transport, then request a test for the operator mailbox. Only an explicitly authorized environment using HTTPS with MAIL_MODE=smtp and the correct provider app password can send externally. Sender, authentication user, server, port and STARTTLS policy are set on the backend. Sandbox verification checks local rendering. Sent denotes SMTP acceptance. Confirmation in the destination mailbox remains a separate check.
6. Select New organization and supply a company, unique code, owner, plan, limit, expiration and entitlements. Creation reserves the first seat, creates an invited owner, queues an activation and operator notification and logs provisioning atomically. Pending organizations cannot sign in. Manage permits changing terms, resending pending activation, suspension, resumption and permanent revocation. Renewal updates terms without replacing tenant records.
7. Open the invitation link within 24 hours. The secret is carried in the URL fragment, submitted in the activation POST and consumed once. Set a strong password and accept the account policy. Use /org/CODE/login or enter the code at /. The license ID is distinct from the invitation token. The application enforces online database entitlements. There is no signed offline activation system.
8. In Employee access create staff or partner accounts. Ordinary employees wait for Release. Other roles receive invitations on creation. Use Select all to select eligible active employee-role rows in the current filter. Up to 500 addresses per request. Resend invalidates pending invitations. Revoke or Force logout removes sessions. Bulk mobile release for other staff roles remains outstanding.
9. From Attendance optionally set an office center and radius from 25 to 50,000 metres. The browser requests coordinates for a required punch. The server computes distance. Coordinates are device-supplied and can be inaccurate. Evaluate employee consent, data retention and local requirements before real use.

## API map

All business paths below start with /api/v1/enterprise/. POST requests require the exact configured Origin. All operations except activation require a session cookie. Sign in with POST /api/v1/auth/login using email, password and the managed code. GET /api/v1/auth/me returns current role and asset grants. POST /api/v1/auth/logout invalidates the session.

| Method and path | Inputs or outputs |
| --- | --- |
| GET platform | Operator directory, license suffixes, module catalog, delivery metadata and recent audit events |
| POST organizations | name, code, industry, contact, admin, phone, address, city, country, plan, modules, seats, expires |
| POST license | code, revision, action and optional terms. Update, Suspend, Resume, Revoke or Resend |
| POST mail | Save with password, Enable, Disable, Verify, Test or Retry with failed job ID |
| POST activate | token, password and accept=true |
| GET overview | Tenant, granted registers and counts, newest 500 records per kind, accessible attendance and audit rows |
| GET / POST people | Employee directory or provision name, email, employeeId, department, site, designation, role and optional manager |
| POST release | emails and Release, Resend, Force logout or Revoke |
| POST attendance-policy | fence with latitude, longitude and radius in metres, or null |
| POST punch | In, Break, Resume or Out as action and optional latitude and longitude |
| POST records | kind, title and applicable parent, product, person, partner, quantity, amount, date and notes |
| POST decision | kind, ref, reason and Approve, Reject, Start or Complete |

Use the rule list returned by overview to identify allowed fields and transitions. Amounts are integer paise. A parent reference may be copied from the preceding register. Quotation and purchase order approval requires another permitted account. Receipt and allocation change product stock atomically and consume the source. Payroll multiplies completed hours for the month by the submitted hourly rate. This is a gross amount only. Reports show total counts and status counts for the loaded window, with browser printing.

## Role and permission matrix

The server enforces the role plus active entitlements. Internal staff can file personal requests, see their own eligible work and view available payslip rows. Wide access in this table means the entire organization. Department and reporting-line restrictions remain open.

| Role | Main grants or restrictions |
| --- | --- |
| Platform administrator | Cross-tenant provisioning, subscriptions, mail and audit metadata. No business workspace |
| Organization owner, organization administrator | Wide licensed operations, employee provisioning and approvals. Cannot approve own requests |
| CEO, auditor | Wide non-personal register reads. Auditor also has audit and existing asset reads |
| Sales manager, sales executive, pre-sales engineer | Leads, customers, opportunities, requirements, BOM, services, quotes and orders. Manager can approve quotations |
| Purchase manager, purchase executive | Vendors and purchase orders. Manager can approve orders |
| Inventory manager, store executive | Products, receipts, allocations and deliveries. Inventory manager has existing asset reads |
| Project manager, project engineer | Projects, installation and tasks |
| Service manager, help desk executive, field support engineer, remote support engineer, resident engineer | Service reports, acceptance, AMC, FMS, tickets and visits |
| Finance manager, accountant | Invoices and payments |
| HR manager, HR executive, reporting manager | HR registers and requests. Manager approval. HR manager can also manage payroll |
| Payroll administrator | Payroll preparation, with independent approval |
| Employee | Released self-service, own records, attendance and equipment requests |
| Customer | Linked quotes, customer orders, deliveries, invoices, AMC and tickets. Can file tickets |
| Vendor | Linked purchase orders and receipts |

## Test data and mobile access

Use the isolated test project only. Export COMPOSE_PROJECT_NAME, APP_ORIGIN, UI_BROWSER_CHANNEL and UI_EVIDENCE_DIR. The latter must be a private sibling directory outside the checkout. On Windows restrict its ACL to the operator. Never share or commit the account files.

- `node tests/integration/demo.mjs` creates two distinct fictional organizations. The local demo-logins.json contains generated email, code, role and password per account. Keep this file private. Reusing the file reuses the tenants. The --verify option checks 28 role logins and basic access through the container API. The --reset option replaces marked seed rows in matching sandbox organizations. Use only on disposable, otherwise untouched fixtures. Manually added records and linked history are not reset.
- Each seed contains 50 staff, five site labels, ten department labels, 90 days of shifts, three pay periods, 150 assets, 200 products, 40 services, 100 leads, 60 customers, 60 opportunities, 60 quotes, 50 orders of each kind, 50 project chains through invoicing, 25 AMC, 10 FMS, 30 vendors, 200 tickets, 50 leave, 100 expenses and 100 daily reports. These are synthetic fixtures. They do not prove financial reconciliation or simulate individual activation events.
- `node tests/integration/enterprise.mjs` provisions separate disposable test accounts and stores test-accounts.json for `node tests/ui/enterprise.mjs`. The test requires an isolated local sandbox with no real mail settings. `node tests/ui/roles.mjs` checks demo logins and menu boundaries in Edge. Allow time for the login rate limiter.
- For a mobile browser, build the same Next.js frontend and open the private organization login at phone width. Allow location only when appropriate. This version has no native build, push, offline sync or store release procedure.

## Encrypted backup and recovery

From the API container working directory /srv, supply an independent ARCHIVE_KEY of 64 random lowercase hex digits via a secret manager. Run `node apps/api/tenant-archive.mjs backup CODE /secure/new-file` on a protected mounted volume. The tool uses a Mongo snapshot transaction, BSON extended JSON, gzip and authenticated encryption. Preserve both encryption keys separately from the archive. Never reuse an output filename.

Use `node apps/api/tenant-archive.mjs recover CODE /secure/new-file` with the matching key. The command validates integrity and tenant membership and compares recovered documents in a new random recovery database. Inspect it in isolation. No application traffic is switched. Sessions, invitations, mail queue, settings and expiry jobs are excluded. This utility handles small tenant-scoped document sets in memory. It does not recreate indexes, unscoped counters, external file storage or global configuration. Use a full replica-set backup plus file storage backup before real deployments. Schedule, retention, cleanup, isolated restore rehearsal and operator-controlled cutover still need production procedures.

## Acceptance evidence

Windows, Microsoft Edge through Playwright, private Compose, synthetic data only. PASS means the named scenario passed. OPEN means incomplete or unverified. BLOCKED requires environment-specific configuration.

| Check | Result |
| --- | --- |
| pnpm test, pnpm typecheck, web lint, Docker production builds for API and web | PASS. One lifecycle and three navigation/design tests, both compilers, production pages generated |
| tests/integration/inventory.mjs, asset-profile.mjs | PASS. Session, scope, concurrent checkout, approval, issue, replacement, return, invoices, profiles, draft, duplicate handling, encrypted fields, QR rotation, scan, four PDF sizes, attachments, imports, history and profile tabs |
| tests/ui/phase-one.mjs, audit.mjs | PASS. 26 main routes and 170 overlapping page checks with no audit failures. Seven viewport widths in the layout suite. Includes planned pages |
| tests/integration/enterprise.mjs | PASS. Two IDs, distinct invitations, valid, malformed and replayed activation, owner isolation, operator boundary, sandbox credential redaction, local test message, seat limit, bulk release, account revocation, attendance transitions and geofence, leave, lead through AMC, independent approval, duplicate receipt, stock balance, disabled modules, suspension, resumption and expiry enforcement |
| tests/ui/enterprise.mjs | PASS. Five platform and 40 owner sections opened. Five phone tabs at 390 × 844, daily report submission and logout |
| tests/ui/activation.mjs | PASS. Fresh extra employee invitation from enterprise fixture, mismatch validation, password activation, login and complete punch / break cycle. Requires a fresh fixture for each run |
| tests/integration/demo.mjs --verify, tests/ui/roles.mjs | PASS. Login and basic visibility across all 28 roles in the API and Edge. 523 menu entries observed across sessions. These checks do not exercise every button or grant combination |
| tests/integration/business.mjs | PASS. Customer ticket, vendor denial and price filtering, field visit and ticket closure, gross pay based on completed shifts, duplicate payroll rejection, independent approval and employee view, expense rejection. Payroll generation requires an unprocessed month with completed workdays |
| Encrypted archive | PASS. One seeded organization, eight collections and 6,885 documents compared after isolated restore |
| Login timing | Observed 14th sorted sample 4.098 s and 27th 16.996 s across 28 browser runs including navigation and intentional login throttling. OPEN for load, latency percentiles under normal traffic, concurrency and memory qualification |
| External email | BLOCKED. No Gmail credential used. No external messages sent. No assertion of SMTP or inbox success |
| Mobile packages and device security | OPEN. Edge phone viewport only. Real GPS accuracy, background operation and device testing outstanding |

### Module completion gates

These are equally weighted milestone percentages, not engineering effort or a production-readiness score. Each completed gate counts for 25 percentage points. U means a usable screen or operator interface. D means server-side storage or processing. T means a representative successful functional exercise beyond opening a screen. F requires all features, negative paths and production acceptance for the module. No module has passed F. Modules sharing a row have the same gate status.

| Area | Verified gates | Milestones | Remaining examples |
| --- | --- | --- | --- |
| Platform administration, organizations, licensing | U D T | 75% | Configurable plan catalog, license rotation, detailed organization page, complete lifecycle, legacy migration |
| Authentication, tenant access and permissions | U D T | 75% | MFA, recovery, branch and field grants, user management for every role, full cross-tenant security review |
| Mail, notifications | U D T | 75% | Real provider, reminder timing and retry tests, in-app notification center and campaign controls |
| Organization dashboard | U D T | 75% | Period comparisons, role-specific charts, custom widgets, global search |
| CRM, customers, opportunities, sales | U D T | 75% | Follow-ups, conversion history, multi-line pricing and quote revision |
| Products, purchasing, stock | U D T | 75% | Multi-warehouse, serial and lot movement, partial receipts, supplier returns and reconciliation |
| Service catalogue, vendor directory | U D | 50% | Supplier evaluation, OEM terms, service costing and dedicated workflow tests |
| Projects, installation, service reports | U D T | 75% | Milestones, budgets, signatures, attachments and resource forecasting |
| Service desk, field visits, AMC | U D T | 75% | Escalation, visit tracking, coverage and renewal management |
| FMS, task register | U D | 50% | Staffing, shift planning and dedicated workflow checks |
| IT assets and equipment | U D T | 75% | Purchase-to-asset synchronization and previously planned submenus |
| Finance | U D T | 75% | General ledger, tax, credit notes, bank reconciliation, partial collections and reconciliation with the legacy invoice register |
| HR directory, employee release and approvals | U D T | 75% | Reporting hierarchy enforcement, configurable multi-stage rules, nonemployee-role app release, seat reclamation |
| Attendance, geofence, leave, daily work reports, expenses | U D T | 75% | Multiple offices, configurable shifts, regularization, accrued balances and receipts |
| Recruitment, performance and on-duty records | U D | 50% | Candidate stages, review cycles, duty-specific workflows and tests |
| Payroll | U D T | 75% | Statutory calculation, deductions, salary components, locked periods and PDF payslips |
| Employee mobile web | U D T | 75% | Offline mode, device management, push notifications and physical-device tests |
| Android and iOS clients | None | 0% | Native builds, signing and distribution |
| Customer and vendor portals | U D T | 75% | Customer confirmation, vendor fulfillment, uploads and statements |
| Reporting and enterprise audit | U D | 50% | BI filters, export testing, completeness and tamper resistance |
| Enterprise document center and team messaging | None | 0% | Central storage, collaboration and real-time conversations. Existing asset attachments remain available |
| Backup and recovery | U D T | 75% | Scheduled jobs, full file recovery, retention, live service recovery and restore authorization |
| Demo and automation | U D T | 75% | Independent reset rehearsal, production-like data quality and CI integration |

### Release decision

Hold production. Current usage is a private evaluation. Keep sandbox data and login files out of production backups and source control. The worker claims one delivery atomically, retries delivery failures up to four attempts and flags abandoned claims for manual investigation. SMTP cannot guarantee exactly-once delivery after an ambiguous network failure. Verify provider responses, retry and duplicate behavior, expired invitation rejection and scheduled renewal notices under controlled conditions. Passwords, tokens and message bodies must stay out of logs and API projections.

Current planning limits include organization-wide HR access, one global email identity per account, fixed India time and currency, one parent-to-child sale chain, a 500-record view limit, simple status transitions and no general edit, delete or cancellation flow for business registers. The overview aggregates all authorized registers on each refresh. Measure and paginate before large deployments. The demo uses preloaded independent fixtures, including some historic rows that are not generated by the live workflows. Do not use them for accounting. Require administrator review of data isolation, privacy, backups, real provider delivery and mobile qualification before deployment.
