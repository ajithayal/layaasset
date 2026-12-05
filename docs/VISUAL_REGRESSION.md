# Visual regression evidence

Use the isolated Compose deployment, a synthetic administrator account and a local evidence directory. Provide APP_ORIGIN, UI_TEST_EMAIL, UI_TEST_PASSWORD and UI_EVIDENCE_DIR in the environment. Run npm run test:ui. The runner uses Playwright Chromium. Install the Playwright browser or set UI_BROWSER_CHANNEL to msedge on Windows.

The audit visits every registered group and submenu, asserts the intended theme and one main heading, checks the skip link, records console and API errors, and measures document overflow in both themes at widths 1920, 1440, 1280, 1024, 768, 390 and 360. Screenshots are saved for each desktop-light page, selected dark pages, login and mobile navigation. The generated audit.json identifies each route and its evidence, and distinguishes designed readiness pages from functional routes.

Evidence in D:/LayaAsset-ui-evidence includes before screenshots for the dashboard, inventory, replacement, invoice and audit. Captures are candidate baselines awaiting approval. The audit checks layout and theme invariants and does not perform pixel-diff assertions or assert full WCAG conformance. No screenshots or database archives from this directory belong in source control.
