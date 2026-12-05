# Testing

Use pnpm typecheck, pnpm test and pnpm build. The lifecycle unit test covers assignment, return, retirement and disposal. Run npm run test:integration against a disposable local Compose stack to exercise login, origin checking, tenant isolation and competing checkout requests. This test creates durable test records.
