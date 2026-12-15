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

The 26 main entries live in `apps/web/app/main-menu.ts`. The sidebar groups the permitted children from `navigation.ts` beneath these entries. Use the arrow beside a parent to expand it, the search icon beside the logo to filter menus, or Ctrl+K / Command+K to search inventory. The route generator retains previous bookmarks. Enforce each new permission at the API boundary.

The shared palette, type and MUI component styles live in `apps/web/app/design-system.ts`. Responsive layout, navigation, charts and native controls use `apps/web/app/globals.css`. Golos Text ships locally with its OFL license in `apps/web/public/branding/golos-text`. The login portrait is an original generated image. The application uses local assets and Lucide icons.

The Next shell, boards, and report controls are in `apps/web/app`. The authenticated REST controllers and organization-scoped MongoDB models are in `apps/api/src`. Company and site select assets within the signed-in organization. Older assets without these fields are visible under All companies and All sites.

## Asset registration and labels

Open Asset Management and choose Add asset. A draft can be resumed from Drafts, bulk import & labels. Open the asset name for its full profile or use View details for the quick view. Use System Administration → Asset categories and label settings to configure registration fields, ID format and default labels. The API requires ASSET_ENCRYPTION_KEY when a license key is entered. See docs/SECURITY.md for key configuration and account scope.
