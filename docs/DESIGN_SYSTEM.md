# LayaAsset design system

The MUI theme in apps/web/app/design-system.ts provides light and dark palettes and exposes the same tokens through CssBaseline for native shell styles. Light mode uses a cool canvas (#eef2f8), white surface, deep slate text (#16203a), and cobalt primary (#254fc3). Dark mode uses #111827 and #182237 surfaces with high-contrast foreground and primary tokens. The theme also defines semantic states, a 12 px base radius, 8 px spacing, shadow, 160 ms motion and a 900 px desktop sidebar breakpoint. Reduced-motion preferences suppress transitions and animation.

The shared shell supplies nested navigation, breadcrumbs, theme choice with a system option, a profile menu, and permission-scoped asset search. Modules use the same headings, buttons, inputs, accordions, cards, tabs, dialogs, and data grids. Catalog cards and activity summaries use existing inventory and request APIs. Company, site, manufacturer and other missing master-data APIs remain separate product work.

The inventory view supports tag, serial, employee, location and category search. The list has native MUI sorting, pagination, column controls, selection and export. Replacement and return actions remain enforced by the backend. The workflow stepper reflects persisted stages, and the comparison surface exposes current asset tags and recorded accessory information.

Shared motion uses short vertical reveals on primary content, staggered entrance on the first three catalog cards, backdrop-assisted right drawers, and bottom-center feedback. Sidebar expansion retains the existing collapse interaction. Page, card and chart movement is disabled under prefers-reduced-motion, and drawers and feedback use zero duration in that preference.
