# LayaAsset

Enterprise IT asset management by Laya Tech Pvt. Ltd. Version target 1.0.0. Current development scope is documented in [implementation status](docs/IMPLEMENTATION_STATUS.md).

## Run a private local instance

Use Docker Compose v2 and open http://localhost:8080 after running:

```sh
docker compose up --detach --build --wait
```

Provision an administrator using the API container’s CLI. Supply BOOTSTRAP_EMAIL, BOOTSTRAP_ORG and BOOTSTRAP_PASSWORD through your terminal environment. Use a unique password of at least 14 characters. Clear the bootstrap variables after provisioning.

```sh
docker compose run --rm -e BOOTSTRAP_EMAIL -e BOOTSTRAP_ORG -e BOOTSTRAP_PASSWORD api node apps/api/dist/main.js --create-admin
```

Sign in and register an asset. Open its details to check it out to an existing user in your organization, check it in, or see its history. The overview queries MongoDB through the API.

## Development

Install Node.js 26 LTS and pnpm 11.25.0. Run `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test` and `pnpm build`. With Compose running, `npm run test:integration` seeds random test accounts and assets into the configured database. Use only a disposable stack for this test.

The Compose configuration is for loopback development. Review [deployment](docs/DEPLOYMENT.md) before any shared environment.
