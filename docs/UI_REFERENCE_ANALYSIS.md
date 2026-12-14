# Reference design analysis

The public Ordino catalog was inspected in a real browser at desktop, tablet and mobile widths. The public navigation exposed overview, scan, history, hubs, journeys, catalog, orders, team, clients, insights, targets, reports, settings, appearance and help. Products and Stock were also visited. A separate Playwright survey followed up to 42 public same-origin pages, including linked tabs, and found no unavailable pages within that sample. The catalog was the source for detailed component measurements. Secondary pages received a route and layout survey. A complete interaction-by-interaction review of every secondary page was outside that survey.

## Catalog observations

- The catalog separates the page heading and primary action from section tabs, search, and a client filter. Related records are grouped into repeatable cards. Product names, secondary identifiers and indicators use different visual weights.
- Computed light styles included body background RGB 221, 225, 231, text RGB 22, 24, 34, Urbanist 14 px with 500 weight and 20.3 px line height. The main heading measured approximately 33 px at 600 weight and the observed section heading measured 17 px at 600.
- The primary action used RGB 15, 116, 102, 13.5 px at 600 weight, a 999 px radius, and 18 px horizontal padding. The catalog search used RGB 253, 253, 254, a 999 px radius, and a subtle inset border. The reference exposes a dark-mode control and separate appearance settings.

## Evidence

The reference captures are in the local evidence directory, D:/LayaAsset-ui-evidence, as reference-catalog-1440.jpg, reference-catalog-768.jpg, and reference-catalog-390.jpg. They are reference evidence only. The LayaAsset implementation uses its existing logo, a separate blue-led palette, a vertical navigational hierarchy, original component code, and inventory-specific content. No commercial template source or branded assets were incorporated.

Reference: https://demo.codeandchill.store/ordino/catalog

## Supplied interaction recording

The supplied 58.5-second Ordino recording showed animated view changes, card-driven actions, right-side detail panels, short post-action feedback, and chart reveals. The evidence sheets in the local evidence directory sample the first and second halves of the video. LayaAsset applies those interaction principles through brief page reveals, contextual detail drawers, status feedback, and motion-aware workflow and chart updates. Order drag-and-drop and undo belong to the reference's order product and are not introduced into locked inventory approvals or completed handovers.
