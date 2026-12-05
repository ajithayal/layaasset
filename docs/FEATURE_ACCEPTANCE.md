# Feature acceptance matrix

See [UI and responsive verification](UI_UX_AUDIT.md) for shared-shell and route audit evidence. Visual verification does not change any feature's readiness.

The application uses the workspace at / for the listed implemented views. Planned entries have no published route or API.

| Menu | Submenu | UI | API | Data | Permission | Status | Validation or known limits |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Dashboard | Executive Overview | / → Overview | GET /dashboard | assets | Signed in | Partial | Status totals available; filters and other widgets pending |
| Dashboard | Asset Analytics | — | — | — | — | Planned | Pending implementation |
| Dashboard | Financial Overview | — | — | — | — | Planned | Pending implementation |
| Dashboard | Infrastructure Overview | — | — | — | — | Planned | Pending implementation |
| Dashboard | Alerts & Activities | — | — | — | — | Planned | Pending implementation |
| Asset Management | All Assets | / → Assets | /assets; /assets/:id/history; /assets/:id/transition | assets; assethistories | Scoped user; admin for writes | Partial | Existing inventory workflow; dedicated routes or full specification pending |
| Asset Management | Add Asset | / → Assets | /assets; /assets/:id/history; /assets/:id/transition | assets; assethistories | Scoped user; admin for writes | Partial | Existing inventory workflow; dedicated routes or full specification pending |
| Asset Management | Asset Models | — | — | — | — | Planned | Pending implementation |
| Asset Management | Laptop Issue | /assets/laptop-issue | /equipment/requests | equipmentrequests, assets | equipment.request | Functional | Accessories recorded as a checklist |
| Asset Management | Laptop Return | /assets/laptop-return | /equipment/requests | equipmentrequests, assets | equipment.request | Functional | Outstanding equipment blocks completion |
| Asset Management | Laptop Replacement | /assets/laptop-replacement | /equipment/requests | equipmentrequests, assets | equipment.request | Functional | Old and new asset updates commit together |
| Asset Management | Asset Transfer | — | — | — | — | Planned | Pending implementation |
| Asset Management | Asset History | / → Assets | /assets; /assets/:id/history; /assets/:id/transition | assets; assethistories | Scoped user; admin for writes | Partial | Existing inventory workflow; dedicated routes or full specification pending |
| Asset Management | Retired Assets | / → Assets | /assets; /assets/:id/history; /assets/:id/transition | assets; assethistories | Scoped user; admin for writes | Partial | Existing inventory workflow; dedicated routes or full specification pending |
| Asset Management | Archived Assets | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Infrastructure Inventory | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Servers | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Virtual Machines | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Storage | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Firewalls | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Switches | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Routers | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Wireless Devices | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Endpoints | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Cloud Resources | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Asset Relationships | — | — | — | — | Planned | Pending implementation |
| IT Infrastructure | Infrastructure Models | — | — | — | — | Planned | Pending implementation |
| Network Management | Subnets & CIDR | — | — | — | — | Planned | Pending implementation |
| Network Management | IP Allocations | — | — | — | — | Planned | Pending implementation |
| Network Management | MAC Inventory & Bindings | — | — | — | — | Planned | Pending implementation |
| Network Management | VLANs | — | — | — | — | Planned | Pending implementation |
| Network Management | Duplicate Addresses | — | — | — | — | Planned | Pending implementation |
| Network Management | Network Topology | — | — | — | — | Planned | Pending implementation |
| Network Management | Managed Network Integrations | — | — | — | — | Planned | Pending implementation |
| Software & Licenses | Software Catalog | — | — | — | — | Planned | Pending implementation |
| Software & Licenses | License Inventory | — | — | — | — | Planned | Pending implementation |
| Software & Licenses | License Allocations | — | — | — | — | Planned | Pending implementation |
| Software & Licenses | License Compliance | — | — | — | — | Planned | Pending implementation |
| Software & Licenses | Renewals | — | — | — | — | Planned | Pending implementation |
| Software & Licenses | Software Vendors | — | — | — | — | Planned | Pending implementation |
| Inventory Management | Stock Overview | — | — | — | — | Planned | Pending implementation |
| Inventory Management | Accessories | — | — | — | — | Planned | Pending implementation |
| Inventory Management | Consumables | — | — | — | — | Planned | Pending implementation |
| Inventory Management | Components | — | — | — | — | Planned | Pending implementation |
| Inventory Management | Stock Movements | — | — | — | — | Planned | Pending implementation |
| Inventory Management | Reorder Alerts | — | — | — | — | Planned | Pending implementation |
| Invoice Management | Invoice Dashboard | /invoices | GET /invoices | invoices | invoices.manage | Functional | Currency totals within the current register |
| Invoice Management | All Invoices | /invoices/all-invoices | GET /invoices | invoices | invoices.manage | Functional | Register and filters |
| Invoice Management | Add Invoice | /invoices/add-invoice | POST /invoices | invoices | invoices.manage | Functional | Tax validation and asset links |
| Invoice Management | Suppliers | — | — | — | — | Planned | Supplier master records |
| Invoice Management | Asset Invoice Mapping | /invoices/asset-invoice-mapping | GET/POST /invoices | invoices, assets | invoices.manage | Functional | Links set when registering an invoice |
| Invoice Management | Invoice Documents | — | — | — | — | Planned | Secure attachment storage |
| Invoice Management | Invoice Reports | — | — | — | — | Planned | PDF and Excel generation |
| People & Organization | Customers | — | — | — | — | Planned | Pending implementation |
| People & Organization | Companies | — | — | — | — | Planned | Pending implementation |
| People & Organization | Sites | — | — | — | — | Planned | Pending implementation |
| People & Organization | Locations | — | — | — | — | Planned | Pending implementation |
| People & Organization | Departments | — | — | — | — | Planned | Pending implementation |
| People & Organization | Employees | /organization/employees | GET/POST /employees | employees | equipment.manage | Partial | Registration and list; profiles and edits pending |
| People & Organization | Teams | — | — | — | — | Planned | Pending implementation |
| People & Organization | Cost Centers | — | — | — | — | Planned | Pending implementation |
| People & Organization | Organization Directory | — | — | — | — | Planned | Pending implementation |
| Maintenance | Maintenance Calendar | — | — | — | — | Planned | Pending implementation |
| Maintenance | Work Orders | — | — | — | — | Planned | Pending implementation |
| Maintenance | Preventive Maintenance | — | — | — | — | Planned | Pending implementation |
| Maintenance | Corrective Maintenance | — | — | — | — | Planned | Pending implementation |
| Maintenance | Warranties | — | — | — | — | Planned | Pending implementation |
| Maintenance | AMC Contracts | — | — | — | — | Planned | Pending implementation |
| Maintenance | Service History | — | — | — | — | Planned | Pending implementation |
| Service Desk | My Tickets | — | — | — | — | Planned | Pending implementation |
| Service Desk | All Tickets | — | — | — | — | Planned | Pending implementation |
| Service Desk | Create Ticket | — | — | — | — | Planned | Pending implementation |
| Service Desk | Support Queues | — | — | — | — | Planned | Pending implementation |
| Service Desk | SLA Policies | — | — | — | — | Planned | Pending implementation |
| Service Desk | Escalations | — | — | — | — | Planned | Pending implementation |
| Service Desk | Ticket Reports | — | — | — | — | Planned | Pending implementation |
| Requests & Approvals | My Requests | /approvals/my-requests | /equipment/requests | equipmentrequests | equipment.request | Partial | Laptop types only |
| Requests & Approvals | Create Request | /approvals/create-request | /equipment/requests | equipmentrequests | equipment.request | Partial | Laptop types only |
| Requests & Approvals | Pending Approvals | /approvals/pending-approvals | /equipment/requests | equipmentrequests | equipment.request | Partial | Laptop types only |
| Requests & Approvals | Approval History | /approvals/approval-history | /equipment/requests | equipmentrequests | equipment.request | Partial | Laptop types only |
| Requests & Approvals | Rejected Requests | /approvals/rejected-requests | /equipment/requests | equipmentrequests | equipment.request | Partial | Laptop types only |
| Requests & Approvals | Workflow Rules | — | — | — | — | Planned | Pending implementation |
| Requests & Approvals | Delegations | — | — | — | — | Planned | Pending implementation |
| Asset Audit | Audit Schedules | / → Asset Audit →  | Audit Schedules | GET/POST /audits | audits; asset snapshot | Scoped administrator | Functional | Organization or exact inventory location; up to 500 assets |
| Asset Audit | My Audits | / → Asset Audit →  | My Audits | GET /audits; GET /audits/:id | audits; asset snapshot | Scoped administrator | Functional | Existing administrator permission model |
| Asset Audit | Scan & Verify | / → Asset Audit →  | Scan & Verify | GET /audits/:id; POST /audits/:id/finding | audits; asset snapshot | Scoped administrator | Functional | Tag input or keyboard-wedge scanner; camera scanning pending |
| Asset Audit | Audit Discrepancies | / → Asset Audit →  | Audit Discrepancies | GET /audits; GET /audits/:id | audits; asset snapshot | Scoped administrator | Functional | Existing administrator permission model |
| Asset Audit | Corrective Actions | / → Asset Audit →  | Corrective Actions | GET /audits/:id; POST /audits/:id/correction | audits; asset snapshot | Scoped administrator | Functional | Requires an administrator other than the original auditor |
| Asset Audit | Audit History | / → Asset Audit →  | Audit History | GET /audits; GET /audits/:id | audits; asset snapshot | Scoped administrator | Functional | Existing administrator permission model |
| Asset Audit | Audit Reports | / → Asset Audit →  | Audit Reports | GET /audits; GET /audits/:id | audits; asset snapshot | Scoped administrator | Functional | CSV export; PDF and Excel pending |
| Reports & Analytics | Inventory Reports | — | — | — | — | Planned | Pending implementation |
| Reports & Analytics | Allocation Reports | — | — | — | — | Planned | Pending implementation |
| Reports & Analytics | Financial & Depreciation | — | — | — | — | Planned | Pending implementation |
| Reports & Analytics | Warranty & AMC | — | — | — | — | Planned | Pending implementation |
| Reports & Analytics | License Compliance | — | — | — | — | Planned | Pending implementation |
| Reports & Analytics | Network Inventory | — | — | — | — | Planned | Pending implementation |
| Reports & Analytics | Maintenance Reports | — | — | — | — | Planned | Pending implementation |
| Reports & Analytics | Audit & Compliance | — | — | — | — | Planned | Pending implementation |
| Reports & Analytics | Custom Reports | — | — | — | — | Planned | Pending implementation |
| Import & Export | Import Assets | — | — | — | — | Planned | Pending implementation |
| Import & Export | Import Catalogs | — | — | — | — | Planned | Pending implementation |
| Import & Export | Bulk Update | — | — | — | — | Planned | Pending implementation |
| Import & Export | Bulk Transfer | — | — | — | — | Planned | Pending implementation |
| Import & Export | Export Data | — | — | — | — | Planned | Pending implementation |
| Import & Export | Legacy Migration | — | — | — | — | Planned | Pending implementation |
| Notifications | Inbox | — | — | — | — | Planned | Pending implementation |
| Notifications | Unreads | — | — | — | — | Planned | Pending implementation |
| Notifications | Notification Preferences | — | — | — | — | Planned | Pending implementation |
| Notifications | Reminder Policies | — | — | — | — | Planned | Pending implementation |
| Notifications | Email Templates | — | — | — | — | Planned | Pending implementation |
| Notifications | Delivery History | — | — | — | — | Planned | Pending implementation |
| Administration | General Settings | — | — | — | — | Planned | Pending implementation |
| Administration | Company Branding | — | — | — | — | Planned | Pending implementation |
| Administration | Users | — | — | — | — | Planned | Pending implementation |
| Administration | Roles & Permissions | — | — | — | — | Planned | Pending implementation |
| Administration | Authentication & SSO | — | — | — | — | Planned | Pending implementation |
| Administration | SMTP | — | — | — | — | Planned | Pending implementation |
| Administration | Custom Fields | — | — | — | — | Planned | Pending implementation |
| Administration | Custom Forms | — | — | — | — | Planned | Pending implementation |
| Administration | Asset Numbering | — | — | — | — | Planned | Pending implementation |
| Administration | QR & Barcode Settings | — | — | — | — | Planned | Pending implementation |
| Administration | API Tokens | — | — | — | — | Planned | Pending implementation |
| Administration | Integrations | — | — | — | — | Planned | Pending implementation |
| Administration | Security Audit Log | — | — | — | — | Planned | Pending implementation |
| Administration | Regional Settings | — | — | — | — | Planned | Pending implementation |
| System & Support | System Health | — | — | — | — | Planned | Pending implementation |
| System & Support | Job Queue | — | — | — | — | Planned | Pending implementation |
| System & Support | Backup & Restore | — | — | — | — | Planned | Pending implementation |
| System & Support | Storage Health | — | — | — | — | Planned | Pending implementation |
| System & Support | Agent Management | — | — | — | — | Planned | Pending implementation |
| System & Support | Updates & Rollback | — | — | — | — | Planned | Pending implementation |
| System & Support | Activation | — | — | — | — | Planned | Pending implementation |
| System & Support | Version & Notices | — | — | — | — | Planned | Pending implementation |
