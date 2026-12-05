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
