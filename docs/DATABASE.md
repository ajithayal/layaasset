# Database

The local layaasset_db database contains users, sessions, assets, counters, and assethistories. Users have globally unique emails and an organization scope. Sessions reference users and expire through a TTL index. Assets use a unique organization/tag compound index. Organization counters generate tags atomically. Asset history references the asset and records actor, status, assignee changes and reason.

## Domain registers

The modulerecords collection stores organization-scoped register entries for reference data, internal operational records, and inactive configuration drafts. A registry defines allowed fields, formats and approved asset-reference fields for each register. The organization, register and normalized reference form a unique key. Records carry an archive flag and a concurrency revision. The modulechanges collection records append-only create, edit, archive and restore events, written in the same transaction. Existing asset, invoice and audit projections use their original collections.
