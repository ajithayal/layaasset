# Database

The local layaasset_db database contains users, sessions, assets, counters, and assethistories. Users have globally unique emails and an organization scope. Sessions reference users and expire through a TTL index. Assets use a unique organization/tag compound index. Organization counters generate tags atomically. Asset history references the asset and records actor, status, assignee changes and reason.
