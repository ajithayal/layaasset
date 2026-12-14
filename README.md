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

## Phase 1 navigation

Run the private stack with `docker compose up --build -d --wait` and open the configured loopback port (8080 by default). Administrator setup is described above.

The 26 main entries live in `apps/web/app/main-menu.ts`. Each entry supplies a route key, label, Lucide icon, visual group, permission and an empty children array. A target connects the entry to an existing workspace. Entries without a target display their planned state. Previous bookmarks continue to resolve through `navigation.ts`. The sidebar renders permitted children recursively when Phase 2 is approved. Register each new destination with the Next route generator and enforce its permission at the API endpoint.

The Next shell, boards, and report controls are in `apps/web/app`. The authenticated REST controllers and organization-scoped MongoDB models are in `apps/api/src`. Company and site select assets within the signed-in organization. Older assets without these fields are visible under All companies and All sites.

## Asset registration and labels

Open Asset Management and choose Add asset. A draft can be resumed from Drafts, bulk import & labels. Open the asset name for its full profile or use View details for the quick view. Use System Administration → Asset categories and label settings to configure registration fields, ID format and default labels. The API requires ASSET_ENCRYPTION_KEY when a license key is entered. See docs/SECURITY.md for key configuration and account scope.
