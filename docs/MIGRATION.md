# Migration

The existing upstream source serves as a workflow reference. No legacy application source or customer records were imported. An authenticated copy of a source dataset is required for reconciliation.

A future migration should extract organization and lookup records first, then users, inventory and history. Preserve source identifiers in a mapping store and compare source and destination counts, keys and relationships before cutover.

## Reference inspection

Reference source was checked out at upstream v8.8.6 (e808f09) in the separate Assetsoft workspace. Its Laravel inventory routes cover hardware, models, categories, locations, users, software licenses, accessories, consumables and components. Legacy checkout and return are distinct actions. LayaAsset records status and assignment changes together. Asset tags, organization identifiers, assignment targets, and action history need explicit field mappings before an import can preserve provenance.

No customer backup was supplied or queried. Migration counts and reconciliation are pending.
