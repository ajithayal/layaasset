export type Field = { key: string; label: string; kind: string; required?: boolean; options?: string[] };
export type Register = { title: string; fields: Field[]; draft?: boolean; assetFields?: string[] };
export type ModulePage =
  | { kind: 'register'; register: string; filter?: Record<string, string>; partial?: boolean }
  | { kind: 'live'; source: string; description: string }
  | { kind: 'pending'; description: string; dependency: string; facts: string[] };
const field = (key: string, label: string, kind = 'text', required = false): Field => ({ key, label, kind, required });
const choice = (key: string, label: string, options: string[]): Field => ({ ...field(key, label, 'enum', true), options });
const required = (key: string, label: string) => field(key, label, 'text', true);
const name = required('name', 'Name');
const ref = required('reference', 'Reference');
const notes = field('notes', 'Notes');
const tag = required('assetTag', 'Asset tag');
const contact = field('owner', 'Responsible email', 'email');
const start = field('start', 'Start date', 'date');
const due = field('due', 'Due date', 'date');
const state = choice('status', 'Status', ['Open', 'In progress', 'Resolved', 'Closed']);
const type = (options: string[]) => choice('type', 'Record type', options);
export const registers: Record<string, Register> = {
  models: { title: 'Hardware model', fields: [name, required('manufacturer', 'Manufacturer'), field('category', 'Category'), field('modelNumber', 'Model number'), notes] },
  relationships: { title: 'Asset relationship', fields: [ref, required('from', 'Parent asset tag'), required('to', 'Related asset tag'), type(['Depends on', 'Hosted by', 'Connected to', 'Contains']), notes], assetFields: ['from', 'to'] },
  subnets: { title: 'Subnet', fields: [name, field('cidr', 'CIDR range', 'cidr', true), field('site', 'Site'), notes] },
  addresses: { title: 'IP allocation', fields: [field('address', 'IP address', 'ip', true), tag, choice('status', 'Allocation status', ['Assigned', 'Reserved']), field('site', 'Site'), notes], assetFields: ['assetTag'] },
  bindings: { title: 'MAC binding record', fields: [field('mac', 'MAC address', 'mac', true), tag, field('address', 'IP address', 'ip'), field('hostname', 'Hostname'), notes], assetFields: ['assetTag'] },
  vlans: { title: 'VLAN', fields: [ref, name, required('site', 'Site'), field('vlan', 'VLAN identifier', 'number', true), field('cidr', 'CIDR range', 'cidr'), notes] },
  software: { title: 'Software product', fields: [name, required('publisher', 'Publisher'), field('version', 'Version'), notes] },
  licenses: { title: 'License entitlement', fields: [ref, required('product', 'Software product'), field('seats', 'Licensed seats', 'number', true), field('used','Seats in use','number'), start, due, contact, notes] },
  vendors: { title: 'Software vendor', fields: [name, contact, field('website', 'Website'), notes] },
  stock: { title: 'Stock catalog item', fields: [ref, name, type(['Accessory', 'Consumable', 'Component']), field('manufacturer', 'Manufacturer'), field('model', 'Model'), notes] },
  suppliers: { title: 'Invoice supplier', fields: [name, contact, field('phone', 'Phone'), field('taxId', 'Tax registration'), notes] },
  organization: { title: 'Organization record', fields: [ref, name, type(['Customer', 'Company', 'Site', 'Location', 'Department', 'Team', 'Cost center']), field('parent', 'Parent reference'), contact, notes] },
  work: { title: 'Work order', fields: [ref, tag, type(['Preventive', 'Corrective']), state, start, due, contact, notes], assetFields: ['assetTag'] },
  coverage: { title: 'Coverage record', fields: [ref, tag, type(['Warranty', 'AMC']), field('provider', 'Provider'), start, due, notes], assetFields: ['assetTag'] },
  tickets: { title: 'Support ticket', fields: [ref, required('subject', 'Subject'), field('requester', 'Requester email', 'email', true), field('assetTag', 'Asset tag'), state, choice('priority', 'Priority', ['Low', 'Normal', 'High', 'Critical']), contact, notes], assetFields: ['assetTag'] },
  queues: { title: 'Support queue', fields: [name, contact, notes] },
};
export const modulePages: Record<string, ModulePage> = {};
function data(ids: string, register: string, partial = false, filter?: Record<string, string>) {
  for (const id of ids.split(' ')) modulePages[id] = { kind: 'register', register, partial, filter };
}
function live(ids: string, source: string, description: string) {
  for (const id of ids.split(' ')) modulePages[id] = { kind: 'live', source, description };
}
function pending(id: string, description: string, dependency: string, facts: string[]) {
  modulePages[id] = { kind: 'pending', description, dependency, facts };
}
function draft(id: string, title: string, fields: Field[]) {
  registers[id] = { title, fields: [...fields, notes], draft: true };
  data(id, id, true);
}
data('assets-asset-models infrastructure-infrastructure-models', 'models');
data('infrastructure-asset-relationships network-network-topology', 'relationships', true);
data('network-subnets-and-cidr', 'subnets', true);
data('network-ip-allocations', 'addresses');
data('network-mac-inventory-and-bindings', 'bindings');
data('network-vlans', 'vlans');
data('software-software-catalog', 'software');
data('software-license-inventory software-renewals', 'licenses', true);
data('software-software-vendors', 'vendors');
data('inventory-stock-overview', 'stock', true);
for (const [id, value] of [['accessories', 'Accessory'], ['consumables', 'Consumable'], ['components', 'Component']]) data('inventory-' + id, 'stock', true, { type: value });
data('invoices-suppliers', 'suppliers');
for (const [id, value] of [['customers', 'Customer'], ['companies', 'Company'], ['sites', 'Site'], ['locations', 'Location'], ['departments', 'Department'], ['teams', 'Team'], ['cost-centers', 'Cost center']]) data('organization-' + id, 'organization', false, { type: value });
data('organization-organization-directory', 'organization');
data('maintenance-maintenance-calendar maintenance-work-orders', 'work', true);
data('maintenance-preventive-maintenance', 'work', true, { type: 'Preventive' });
data('maintenance-corrective-maintenance', 'work', true, { type: 'Corrective' });
data('maintenance-warranties', 'coverage', false, { type: 'Warranty' });
data('maintenance-amc-contracts', 'coverage', false, { type: 'AMC' });
data('service-desk-all-tickets service-desk-create-ticket', 'tickets', true);
data('service-desk-support-queues', 'queues');
draft('service-desk-sla-policies', 'SLA policy', [name, field('target', 'Target hours', 'number')]);
draft('reports-custom-reports', 'Report definition', [name, field('source', 'Data source')]);
draft('approvals-workflow-rules', 'Workflow rule', [name, contact, field('condition', 'Condition')]);
draft('approvals-delegations', 'Delegation', [field('principal', 'Delegating user', 'email', true), field('delegate', 'Delegate', 'email', true), start, due]);
draft('notifications-notification-preferences', 'Notification preferences', [choice('channel', 'Channel', ['In app', 'Email']), field('timezone', 'Time zone')]);
draft('notifications-reminder-policies', 'Reminder policy', [name, field('days', 'Days before due', 'number')]);
draft('notifications-email-templates', 'Email template', [required('subject', 'Subject'), field('message', 'Message')]);
draft('administration-general-settings', 'General settings', [required('organizationName', 'Organization display name'), contact]);
draft('administration-company-branding', 'Company branding', [required('brandName', 'Display name'), field('color', 'Brand color')]);
draft('administration-authentication-and-sso', 'Authentication & SSO', [name, field('issuer', 'Issuer URL')]);
draft('administration-smtp', 'SMTP', [required('host', 'Mail hostname'), field('port', 'Port', 'number'), field('sender', 'Sender email', 'email')]);
draft('administration-custom-fields', 'Custom field', [name, field('category', 'Asset category'), choice('fieldType', 'Field type', ['Text', 'Number', 'Date', 'Boolean'])]);
draft('administration-custom-forms', 'Custom form', [name, field('category', 'Asset category'), field('layout', 'Proposed fields')]);
draft('administration-asset-numbering', 'Asset numbering', [required('prefix', 'Proposed prefix'), field('length', 'Sequence length', 'number')]);
draft('administration-qr-and-barcode-settings', 'QR and barcode settings', [choice('type', 'Format', ['QR', 'Code 128']), name]);
draft('administration-integrations', 'Integration proposal', [name, field('purpose', 'Business purpose')]);
draft('administration-regional-settings', 'Regional settings', [required('locale', 'Locale'), field('currency', 'Currency'), field('timezone', 'Time zone')]);
draft('network-managed-network-integrations', 'Managed network integration', [name, field('site', 'Site')]);

live('dashboard-asset-analytics reports-inventory-reports import-export-export-data', 'assets', 'Review and export existing inventory records.');
live('dashboard-financial-overview reports-financial-and-depreciation invoices-invoice-reports', 'invoices', 'Review recorded invoice totals. Depreciation and generated reports are pending.');
live('dashboard-infrastructure-overview infrastructure-infrastructure-inventory reports-network-inventory', 'infrastructure', 'Review hardware classified in the asset register.');
for (const key of ['servers', 'virtual-machines', 'storage', 'firewalls', 'switches', 'routers', 'wireless-devices', 'endpoints', 'cloud-resources']) live('infrastructure-' + key, key, 'View registered inventory in this infrastructure category.');
live('dashboard-alerts-and-activities', 'history', 'Review recorded asset lifecycle activity. Alert delivery is pending.');
live('reports-allocation-reports', 'assigned', 'Review currently assigned inventory.');
live('reports-warranty-and-amc', 'coverage', 'Review stored warranty and maintenance contract dates.');
live('software-license-compliance reports-license-compliance', 'licenses', 'Review recorded entitlements. Compliance scoring awaits seat tracking.');
live('maintenance-service-history reports-maintenance-reports', 'work', 'Review recorded maintenance work orders.');
live('service-desk-my-tickets', 'own-tickets', 'Review support records where you are the requester.');
live('service-desk-ticket-reports', 'tickets', 'Review and export recorded support tickets.');
live('reports-audit-and-compliance', 'audits', 'Review physical audit summaries.');
live('administration-users', 'users', 'Review accounts in this organization.');
live('administration-roles-and-permissions', 'roles', 'Review application permission grants.');
live('administration-security-audit-log', 'changes', 'Review register changes and administrative draft edits.');
live('system-system-health system-storage-health', 'health', 'Inspect the live MongoDB connection. Attachment storage is pending.');
live('system-version-and-notices', 'version', 'Review application version and license.');

const unavailable = [
  ['assets-asset-transfer', 'Move assigned equipment between recipients or sites.', 'The authorized transfer transaction is pending.', 'Source asset|Destination site|Approval and history'],
  ['assets-archived-assets', 'Review assets archived from active inventory.', 'A reversible archive lifecycle action is pending.', 'Archive reason|Original history|Restore authorization'],
  ['network-duplicate-addresses', 'Review address conflicts across sites.', 'Cross-site conflict evaluation is pending.', 'IP address|Site|Related asset'],
  ['software-license-allocations', 'Allocate seats to users and devices.', 'Seat reservation and release are pending.', 'Entitlement|Assignee|Remaining seats'],
  ['inventory-stock-movements', 'Review stock movement history.', 'A stock ledger is required.', 'Stock item|Movement quantity|Destination'],
  ['inventory-reorder-alerts', 'Review low-stock items.', 'Reorder evaluation requires verified balances.', 'Stock item|Available balance|Threshold'],
  ['invoices-invoice-documents', 'Access documents linked to invoices.', 'Secure attachment storage and authorization are pending.', 'Invoice reference|Document|Access history'],
  ['service-desk-escalations', 'Review cases ready for escalation.', 'An SLA clock and delivery worker are pending.', 'Ticket|Due time|Responsible queue'],
  ['import-export-import-assets', 'Bring normalized records into inventory.', 'File validation and transactional import are pending.', 'Source format|Preview|Validation report'],
  ['import-export-import-catalogs', 'Load catalog reference data.', 'Mapping and duplicate handling are pending.', 'Register|Column map|Validation report'],
  ['import-export-bulk-update', 'Edit multiple scoped assets.', 'Bulk validation and rollback are pending.', 'Selected assets|Fields|Review'],
  ['import-export-bulk-transfer', 'Move multiple assets between locations.', 'The transfer transaction is required first.', 'Source site|Destination|Approval'],
  ['import-export-legacy-migration', 'Reconcile a legacy import.', 'A source adapter and reconciliation are pending.', 'Source|Field mapping|Reconciliation'],
  ['notifications-inbox', 'View delivered notifications.', 'Notification persistence and delivery workers are pending.', 'Notification|Channel|Delivery'],
  ['notifications-unreads', 'Review unread notifications.', 'Notification persistence is pending.', 'Notification|Delivered at|Read state'],
  ['notifications-delivery-history', 'Review delivery attempts.', 'Delivery workers are pending.', 'Channel|Attempt|Status'],
  ['administration-api-tokens', 'Manage scoped service access.', 'Token issuance and revocation are pending.', 'Token name|Scope|Expiry'],
  ['system-job-queue', 'Review scheduled and running work.', 'The worker and queue provider are pending.', 'Queue|Run state|Failure reason'],
  ['system-backup-and-restore', 'Review recovery options.', 'Managed scheduling and restore controls are pending.', 'Backup location|Retention|Authorization'],
  ['system-agent-management', 'Review inventory agents.', 'Enrollment and reporting are pending.', 'Agent|Last seen|Version'],
  ['system-updates-and-rollback', 'Review upgrade readiness.', 'Update orchestration is pending.', 'Current release|Target|Rollback plan'],
  ['system-activation', 'Review deployment activation.', 'No activation service is configured.', 'Deployment ID|Activation status'],
];
for (const [id, description, dependency, facts] of unavailable) pending(id, description, dependency, facts.split('|'));
