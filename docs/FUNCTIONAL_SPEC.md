# LayaAsset functional specification

This is the design baseline for the next implementation phase. It extends the running inventory build into an enterprise ITAM, IPAM and service desk platform. Dashboard and Asset Management retain the supplied labels. The other fifteen groups have proposed submenu names chosen to cover the supplied features within the requested counts. One capability may appear in multiple menus for different audiences. For example, warranty records are edited under Maintenance and analyzed under Reports.

## 1. Navigation

The following structure has 17 main menus and 132 submenus. The sidebar uses collapsible groups, an active item indicator, keyboard navigation, and a compact layout for mobile. The dashboard reference informs spacing and hierarchy. LayaAsset retains its own styles and branding. Publish a menu entry when its view, access policy, and data path are ready. Per-menu permissions apply to direct URLs, API calls, downloads, and background tasks.

### 1. Dashboard

- Executive Overview
- Asset Analytics
- Financial Overview
- Infrastructure Overview
- Alerts & Activities

### 2. Asset Management

- All Assets
- Add Asset
- Asset Models
- Asset Check-in
- Asset Check-out
- Asset Transfer
- Asset History
- Retired Assets
- Archived Assets

### 3. IT Infrastructure

- Infrastructure Inventory
- Servers
- Virtual Machines
- Storage
- Firewalls
- Switches
- Routers
- Wireless Devices
- Endpoints
- Cloud Resources
- Asset Relationships
- Infrastructure Models

### 4. Network Management

- Subnets & CIDR
- IP Allocations
- MAC Inventory & Bindings
- VLANs
- Duplicate Addresses
- Network Topology
- Managed Network Integrations

### 5. Software & Licenses

- Software Catalog
- License Inventory
- License Allocations
- License Compliance
- Renewals
- Software Vendors

### 6. Inventory Management

- Stock Overview
- Accessories
- Consumables
- Components
- Stock Movements
- Reorder Alerts

### 7. Procurement

- Purchase Requests
- Purchase Orders
- Goods Receipts
- Suppliers
- Invoices
- Budgets
- Purchase History

### 8. People & Organization

- Customers
- Companies
- Sites
- Locations
- Departments
- Employees
- Teams
- Cost Centers
- Organization Directory

### 9. Maintenance

- Maintenance Calendar
- Work Orders
- Preventive Maintenance
- Corrective Maintenance
- Warranties
- AMC Contracts
- Service History

### 10. Service Desk

- My Tickets
- All Tickets
- Create Ticket
- Support Queues
- SLA Policies
- Escalations
- Ticket Reports

### 11. Requests & Approvals

- My Requests
- Create Request
- Pending Approvals
- Approval History
- Rejected Requests
- Workflow Rules
- Delegations

### 12. Asset Audit

- Audit Schedules
- My Audits
- Scan & Verify
- Audit Discrepancies
- Corrective Actions
- Audit History
- Audit Reports

### 13. Reports & Analytics

- Inventory Reports
- Allocation Reports
- Financial & Depreciation
- Warranty & AMC
- License Compliance
- Network Inventory
- Maintenance Reports
- Audit & Compliance
- Custom Reports

### 14. Import & Export

- Import Assets
- Import Catalogs
- Bulk Update
- Bulk Transfer
- Export Data
- Legacy Migration

### 15. Notifications

- Inbox
- Unreads
- Notification Preferences
- Reminder Policies
- Email Templates
- Delivery History

### 16. Administration

- General Settings
- Company Branding
- Users
- Roles & Permissions
- Authentication & SSO
- SMTP
- Custom Fields
- Custom Forms
- Asset Numbering
- QR & Barcode Settings
- API Tokens
- Integrations
- Security Audit Log
- Regional Settings

### 17. System & Support

- System Health
- Job Queue
- Backup & Restore
- Storage Health
- Agent Management
- Updates & Rollback
- Activation
- Version & Notices

## 2. Dashboard

Executive Overview shows scoped totals for all assets, assigned, available, maintenance, retired, and open tickets once the ticket module is available. Category counts, recent activity, and upcoming alerts use live results. Dashboard filters are company, site, department, and date range. The date range applies to activity and trend windows, with current totals labeled separately. Financial Overview groups value by currency before conversion rules exist. Infrastructure Overview combines managed devices, subnets and allocation utilization. Global search covers asset tag, serial, IP, MAC, and assignee within the caller's permitted records.

Financial, software, maintenance, and approval widgets require their corresponding data sources. Missing sources are omitted. An available source with no matching records shows an explicit empty state. Configurable widget layout and live updates follow later phases.

## 3. Workflow contracts

### 1. Installation

Deploy the private Docker stack and verify MongoDB, Redis, and attachment storage. The setup wizard creates the first administrator once, then records branding, regional settings, company structure, authentication, mail, backup settings and system validation. Default timezone is Asia/Kolkata and currency is INR. Verify connectivity without displaying credentials. A completed installation blocks setup re-entry. External access requires an approved HTTPS deployment.

### 2. Procurement and lifecycle

Submit a purchase request, approve or reject it, create a purchase order from approved quantities, and receive items against order lines. Registration links physical assets to receipts when available. Assets start available and can be assigned, returned, transferred, sent to maintenance or retired through allowed transitions. A retired asset can be disposed of with recorded authorization. History records actor, reason, timestamp and previous and new state. Concurrent checkout, receipt retries, and approval retries must preserve assignment and stock consistency.

### 3. Register an asset

Select company, site and category. Enter the common fields and category-specific information. Enter procurement, warranty, and network details where relevant, then attach authorized files. Validate company and site membership, asset fields and attachments on the server. Create a unique asset tag and history entry with the asset. Generate a QR label that points to the authenticated record. Provide a printable label and refresh the scoped dashboard. Employee selection, if present during registration, starts the assignment workflow.

### 4. Assign and return assets

Select an available asset and an authorized recipient, assignment site, department, date, and accessories. When approval applies, record the decision before assigning. Optional handover acknowledgement records the recipient and time. On assignment, commit the asset state, assignee, and audit history together. Queue alerts after commit. Check-in records the return and condition and routes the asset to available inventory or maintenance. Transfers record previous and destination scope and require permission on both sites.

### 5. Manage networks and IPs

Register a site, network equipment and observed relationships. Define VLANs and CIDR ranges. Validate IP membership and represent available, reserved and assigned addresses. Inventory records map a hostname, MAC and IP to known equipment. Show conflicts at the site or network scope and keep desired and observed bindings distinct. Build topology views from recorded inventory relationships. Vendor integrations and any proposed device configuration changes require explicit administrative authorization and audit. The initial delivery uses inventory records and administrative imports.

### 6. Service desk and maintenance

An employee or customer submits a ticket and may select a visible asset. Categorize, prioritize, assign an engineer, start SLA tracking, and record work and component replacement. A resolved ticket awaits confirmation according to policy before closing. Log changes and link completed work to asset service history. Track SLA deadlines, pause reasons and escalations. Employees can access their own tickets.

### 7. Physical asset audit

Schedule an audit for a company, site and department. Assign an auditor and snapshot the expected assets. Scan an asset label and compare serial number, condition, assignee and location. Record missing or mismatched items as discrepancies. Require a separate authorized decision for corrective action. Export the finalized audit and retain the original findings and decisions.

### 8. Warranty and AMC monitoring

Configure reminder windows at 90, 60, 30 and 7 days before expiry, plus expired escalation. The stages cover initial renewal, vendor quotation, approval reminder, urgent reminder and escalation. Send in-app and configured email notifications to the responsible role. Store delivery state and deduplicate by contract, expiry date, policy stage and recipient. Show revised reminders after renewal, and retain earlier decision and delivery history.

## 4. Category-specific forms

All categories share asset name, tag, company, site, status, location, manufacturer, model and serial number where applicable. Common optional groups include purchase date, purchase cost and currency, invoice, supplier, warranty expiry and authorized attachments.

- **Laptop / Desktop** includes processor, RAM, storage, operating system, hostname, IP and MAC. Employee handling goes through checkout.
- **Server** includes processor, RAM, storage, operating system, hostname, management IP, MAC, rack, rack units and virtualization role.
- **Firewall / Router / Switch** includes hostname, management IP, MAC, firmware, VLANs, port count and rack.
- **Storage** includes total capacity, media, RAID, protocol, hostname, management IP and rack.

Administrators manage published field definitions by category. Definitions use stable field identifiers, scoped enums, input types and validation rules. Retain the definition revision with each asset. Switching category updates the visible fields. The API rejects fields outside the applicable definition and reports field-level errors. Existing free-text category records remain readable and can be mapped by administrators.

## 5. Access and data boundaries

- **Super Admin** manages system settings, tenants, roles and backup.
- **IT Admin** manages scoped inventory, network, service, maintenance and eligible procurement. Administration and backups require explicit grants.
- **Asset Manager** manages scoped inventory, procurement, and assigned operational workflows. Infrastructure and network default to read access. Report access is granted explicitly.
- **Employee** sees their own dashboard, assigned assets, tickets and requests within their scope.
- Approval and restore are separate permissions. Audit every approval, manual correction, restore, role change and administrative integration action.
- Resolve tenant membership on the API for every request. Never accept a browser-provided organization as proof of membership. Apply the same rules to jobs, events, import, and exports.

## 6. Architecture and delivery phases

Clients use a responsive Next.js and MUI X frontend through Nginx. NestJS and Fastify provide authenticated REST APIs. MongoDB stores tenant-scoped records. Redis and background workers handle scheduled jobs as introduced. Private attachment storage uses access-controlled application routes. Container images and CI flows use the official repository. A PWA and shared environments follow the readiness gates.

1. **Core** — Existing branding, authentication and scoped inventory plus real navigation, company structure, category-driven registration, dashboard data, checkout and history.
2. **Infrastructure** — Infrastructure inventory, source-of-record IPAM, VLAN and CIDR utilities, software licenses, accessories, consumables and components.
3. **Business operations** — Procurement, maintenance, warranty and AMC, service desk, approvals and physical audits.
4. **Enterprise** — Reporting and export, managed agent enrollment and health, SSO, notifications, attachments, backup and restore, optional activation and updates.
5. **Production readiness** — Data migration and reconciliation, security and access testing, integration tests, approved staging, hardened Docker deployment and operator documentation.

For every published feature, demonstrate a successful workflow, empty/loading/error states, server-side input and role enforcement, tenant isolation, and persistence across reloads. Add concurrency and retry checks to operations that reserve or allocate resources. Use test fixtures only in test environments. Full release acceptance also requires isolated restore and migration tests, accessibility and responsive checks, and administrator approval for public deployment.
