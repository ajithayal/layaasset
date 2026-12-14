# UI and responsive verification

The Playwright audit resolves its route list from the same registry as the sidebar. It covers 17 group landing routes and 133 submenus. Each route records its readiness, HTTP result, heading and skip link checks, shared theme tokens, document overflow at seven widths in both themes, console and API errors, and screenshot paths. Planned routes must show the readiness view and retain their status.

## Browser interactions

In the isolated environment, interactive checks confirmed global search for a saved serial number, asset details and history, card and list views, and a persisted laptop request with workflow progress. The integration suite exercises authorization, tenant boundaries, asset registration and lifecycle, laptop issue and return, replacement, employee acknowledgement, accessory return validation, invoices and audit approvals.

## Findings and limitations

The first browser sweep found a common theme-reload hydration issue. The redesign uses the MUI App Router cache provider to collect server-generated styles in the document head. The final revalidation passed all 150 registered routes with zero unexpected console or API errors, across 2,100 width and theme checks. The anonymous 401 from the initial session probe is expected. A separate smoke test opened and closed the asset detail drawer, verified history, saved a synthetic asset and observed its success snackbar, then confirmed reduced motion disables the page reveal.

The audit is a route and layout check, with limited structural accessibility checks. Full WCAG review, cross-browser comparison, per-dialog overflow and click-through of every workflow variation are separate validation tasks. Features with missing APIs, including company/site/manufacturer metadata, secure uploads and accessory stock, retain their documented limits.

The local evidence directory is D:/LayaAsset-ui-evidence. The route-level report is audit.json. Screenshots use synthetic preview data. The pre-deployment database backup is stored outside the repository and is excluded from screenshot evidence and source control.
