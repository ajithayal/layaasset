# Database

The local layaasset_db database contains users, sessions, assets, counters, and assethistories. Users have globally unique emails and an organization scope. Sessions reference users and expire through a TTL index. Assets use a unique organization/tag compound index. Organization counters generate tags atomically. Asset history references the asset and records actor, status, assignee changes and reason.

## Domain registers

The modulerecords collection stores organization-scoped register entries for reference data, internal operational records, and inactive configuration drafts. A registry defines allowed fields, formats and approved asset-reference fields for each register. The organization, register and normalized reference form a unique key. Records carry an archive flag and a concurrency revision. The modulechanges collection records append-only create, edit, archive and restore events, written in the same transaction. Existing asset, invoice and audit projections use their original collections.

## Phase 2 asset records

The existing assets collection retains its inventory tag and gains a generated assetId, draft and soft-delete flags, a revision, normalized serial and MAC keys, typed category values in details, and QR generation and printing metadata. Organization is the tenant boundary. Company and site retain the application's existing string identifiers. Unique compound indexes enforce inventory tags, published IDs, serials and MAC addresses within their defined scopes.

Asset categories live in asset_categories. The API initializes editable category definitions on first use for each organization. Profile ID and label defaults live in qr_label_templates. Asset assignments and scans live in asset_assignments and qr_scans. AssetDocument metadata points to GridFS files. Registration, lifecycle changes and their audit events use replica-set transactions.

The append-only asset_history collection includes field changes, action, actor and available request context. On startup, existing assethistories rows are copied by their original IDs. Existing assets receive a scan URL and keep their original tags. Historical events retain the information captured when they occurred.
