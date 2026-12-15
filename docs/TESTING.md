# Testing

Use pnpm typecheck, pnpm test and pnpm build. The lifecycle unit test covers assignment, return, retirement and disposal. Run npm run test:integration against a disposable local Compose stack to exercise login, origin checking, tenant isolation and competing checkout requests. This test creates durable test records.

## Validation on 5 December 2026

Frontend and backend production builds, TypeScript checks, the lifecycle unit test and pnpm dependency audit passed. Node.js 26 Docker images built and Compose started on loopback. The MongoDB integration test passed for authenticated asset registration, origin checks, cross-organization isolation, concurrent checkout, dashboard totals, audit history, sign-out and the web entry page.

## Physical Asset Audit validation

Type checks, production builds and the integration suite passed. The suite covered original findings, concurrent duplicate findings, tenant isolation, separate corrective approval, completion gates and immutable completed audits. Local browser checks covered Overview, Assets, all seven audit tabs, a sample audit through completion, and report CSV download.

## Enterprise sidebar validation

Frontend lint, type checks, production builds, lifecycle and navigation unit tests, and Docker integration passed. Integration requested all 149 registered menu URLs and confirmed a missing route returned 404. It also verified a read-only session could read scoped inventory and received 403 for asset creation and audits. Desktop and mobile browser checks covered sidebar expansion, compact mode, search, breadcrumbs, readiness, theme switching, audit navigation, and the existing dashboard and inventory. No frontend errors were captured during the browser checks.

## Employee equipment and invoice validation

The isolated Compose project passed production builds, lint, type checks and automated tests. The integration suite verified both approval stages, rejection of self-approval and premature reservations, inventory waiting, preparation validation, employee-only acknowledgement, replacement and return, outstanding accessory checks, tenant isolation, invoice tax totals and asset links. All 150 menu URLs were checked. The browser saved a test invoice, verified its calculated total and opened Laptop Replacement.

## Application redesign validation

Lint, TypeScript checks, frontend production Docker build, API TypeScript build and unit tests passed. The isolated deployment retained its database. The final Playwright sweep passed 150 menu URLs in both themes at seven widths. Interactive smoke covered catalog views, global search, detail drawer history, equipment progress, add-asset confirmation and reduced motion. The MongoDB integration suite passed after deployment.

## Workspace page and database validation

Run `node tests/ui/module-smoke.mjs` against the isolated loopback stack with `UI_TEST_EMAIL` and `UI_TEST_PASSWORD` set to the test account. The smoke creates and archives a synthetic company record. It checks browser sign-in, reload persistence, archived record visibility, MongoDB health, draft and planned states, and a mobile layout.

The integration suite covers all 108 module endpoints, permission and organization boundaries, register isolation, optimistic revision checks, archive and restore, asset reference validation, and durable change history.

## Phase 1 shell acceptance

`tests/ui/phase-one.mjs` provisions isolated test accounts on the loopback Compose stack. Edge verified all 26 routes in order, a restricted employee session, manager approval by drag and drop, asset allocation, maintenance status changes, license usage, employee search, company and site filters, CSV import, report downloads, keyboard navigation, browser history and saved preferences. The separate responsive audit passed all 150 compatibility routes in both themes at seven viewport widths.

## Phase 2 profile verification

Run `node tests/integration/asset-profile.mjs` against the disposable local Compose stack with APP_ORIGIN and COMPOSE_PROJECT_NAME set. It creates synthetic accounts and records, exercises draft publishing, duplicate checks, concurrency, custom fields, site boundaries, approval separation, uploads, CSV and XLSX imports, QR rotation, label PDF generation, history exports, profile tabs and browser registration. UI_BROWSER_CHANNEL selects the installed browser.

## Presentation regression coverage

On the local Compose deployment, the Next.js production build, lint, type checking, unit tests, inventory integration, asset-profile integration and Phase 1 interaction suite passed. Run the browser checks with the loopback APP_ORIGIN, COMPOSE_PROJECT_NAME and UI_BROWSER_CHANNEL set. Supply a synthetic administrator through UI_TEST_EMAIL and UI_TEST_PASSWORD for the route audit. Set UI_EVIDENCE_DIR outside the repository.

- `node tests/ui/audit.mjs` checked 170 unique URLs including primary navigation, legacy groups and children, aliases, registration and settings. Both themes passed at 360, 390, 768, 1024, 1280, 1440 and 1920 pixels. Checks cover page status, headings, skip links, console errors, API failures, reduced motion and horizontal page overflow. Existing planned pages are included in the rendering checks.
- `node tests/ui/phase-one.mjs` covered all 26 main destinations, submenu navigation, chart grouping, keyboard search, role filtering, approval, allocation, maintenance, license usage, import, export and theme persistence.
- `node tests/integration/asset-profile.mjs` covered all 12 profile tabs, simulated camera input, QR resolution and four PDF label formats. Physical printers and cameras require hardware validation.

At 1440 × 900 the dashboard rail measured 240 px and the header 57 px. The two chart panels began at y=141 and measured 765 × 481 and 371 × 481 px. The local visual report compares seven pairs including mobile, dark mode and login. The raw desktop dashboard comparison found 13.5% of pixels differed by more than 20 in at least one RGB channel. Differences include the organization selectors, inventory chart data, LayaAsset branding, and original login photography. Visual review used representative reference layouts. No one-to-one CRM equivalent exists for several asset workflows.
