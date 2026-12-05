# Testing

Use pnpm typecheck, pnpm test and pnpm build. The lifecycle unit test covers assignment, return, retirement and disposal. Run npm run test:integration against a disposable local Compose stack to exercise login, origin checking, tenant isolation and competing checkout requests. This test creates durable test records.

## Validation on 5 December 2026

Frontend and backend production builds, TypeScript checks, the lifecycle unit test and pnpm dependency audit passed. Node.js 26 Docker images built and Compose started on loopback. The MongoDB integration test passed for authenticated asset registration, origin checks, cross-organization isolation, concurrent checkout, dashboard totals, audit history, sign-out and the web entry page.
