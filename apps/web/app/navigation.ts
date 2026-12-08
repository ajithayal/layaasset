import readiness from './module-readiness.json' with { type: 'json' };

export type Readiness = 'Planned' | 'In Development' | 'Testing' | 'Functional' | 'Verified';
type Permission = 'dashboard.read' | 'assets.read' | 'assets.write' | 'audits.manage' | 'features.read' | 'equipment.request' | 'equipment.manage' | 'invoices.manage';
export type Screen = 'dashboard' | 'assets' | 'audit' | 'status' | 'equipment' | 'employees' | 'invoices';
const moduleReadiness = readiness as Record<string, Readiness>;
const groups = [
  { id: 'dashboard', label: "Dashboard", icon: 'LayoutDashboard', children: ["Executive Overview","Asset Analytics","Financial Overview","Infrastructure Overview","Alerts & Activities"] },
  { id: 'assets', label: "Asset Management", icon: 'Monitor', children: ["All Assets","Add Asset","Asset Models","Laptop Issue","Laptop Return","Laptop Replacement","Asset Transfer","Asset History","Retired Assets","Archived Assets"] },
  { id: 'infrastructure', label: "IT Infrastructure", icon: 'Server', children: ["Infrastructure Inventory","Servers","Virtual Machines","Storage","Firewalls","Switches","Routers","Wireless Devices","Endpoints","Cloud Resources","Asset Relationships","Infrastructure Models"] },
  { id: 'network', label: "Network Management", icon: 'Network', children: ["Subnets & CIDR","IP Allocations","MAC Inventory & Bindings","VLANs","Duplicate Addresses","Network Topology","Managed Network Integrations"] },
  { id: 'software', label: "Software & Licenses", icon: 'FileKey', children: ["Software Catalog","License Inventory","License Allocations","License Compliance","Renewals","Software Vendors"] },
  { id: 'inventory', label: "Inventory Management", icon: 'Boxes', children: ["Stock Overview","Accessories","Consumables","Components","Stock Movements","Reorder Alerts"] },
  { id: 'invoices', label: "Invoice Management", icon: 'FileKey', children: ["Invoice Dashboard","All Invoices","Add Invoice","Suppliers","Asset Invoice Mapping","Invoice Documents","Invoice Reports"] },
  { id: 'organization', label: "People & Organization", icon: 'Users', children: ["Customers","Companies","Sites","Locations","Departments","Employees","Teams","Cost Centers","Organization Directory"] },
  { id: 'maintenance', label: "Maintenance", icon: 'Wrench', children: ["Maintenance Calendar","Work Orders","Preventive Maintenance","Corrective Maintenance","Warranties","AMC Contracts","Service History"] },
  { id: 'service-desk', label: "Service Desk", icon: 'Headset', children: ["My Tickets","All Tickets","Create Ticket","Support Queues","SLA Policies","Escalations","Ticket Reports"] },
  { id: 'approvals', label: "Requests & Approvals", icon: 'ClipboardCheck', children: ["My Requests","Create Request","Pending Approvals","Approval History","Rejected Requests","Workflow Rules","Delegations"] },
  { id: 'audits', label: "Asset Audit", icon: 'ScanBarcode', children: ["Audit Schedules","My Audits","Scan & Verify","Audit Discrepancies","Corrective Actions","Audit History","Audit Reports"] },
  { id: 'reports', label: "Reports & Analytics", icon: 'ChartNoAxesCombined', children: ["Inventory Reports","Allocation Reports","Financial & Depreciation","Warranty & AMC","License Compliance","Network Inventory","Maintenance Reports","Audit & Compliance","Custom Reports"] },
  { id: 'import-export', label: "Import & Export", icon: 'ArrowLeftRight', children: ["Import Assets","Import Catalogs","Bulk Update","Bulk Transfer","Export Data","Legacy Migration"] },
  { id: 'notifications', label: "Notifications", icon: 'Bell', children: ["Inbox","Unreads","Notification Preferences","Reminder Policies","Email Templates","Delivery History"] },
  { id: 'administration', label: "Administration", icon: 'Settings', children: ["General Settings","Company Branding","Users","Roles & Permissions","Authentication & SSO","SMTP","Custom Fields","Custom Forms","Asset Numbering","QR & Barcode Settings","API Tokens","Integrations","Security Audit Log","Regional Settings"] },
  { id: 'system', label: "System & Support", icon: 'ShieldCheck', children: ["System Health","Job Queue","Backup & Restore","Storage Health","Agent Management","Updates & Rollback","Activation","Version & Notices"] },
] as const;

export type IconName = typeof groups[number]['icon'];
export type Menu = {
  id: string; label: string; path: string; parentId: string | null; order: number;
  icon: IconName; permission: Permission; status: Readiness; screen: Screen;
  visibility: 'authorized' | 'administrators'; enabled: boolean;
};
const slug = (label: string) => label.toLowerCase().replaceAll('&', 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function capability(group: string, label: string): Pick<Menu, 'screen' | 'permission'> {
  if (group === 'dashboard' && label === 'Executive Overview') return { screen: 'dashboard', permission: 'dashboard.read' };
  if (group === 'invoices' && ['Invoice Dashboard', 'All Invoices', 'Add Invoice', 'Asset Invoice Mapping'].includes(label)) return { screen: 'invoices', permission: 'invoices.manage' };
  if (group === 'organization' && label === 'Employees') return { screen: 'employees', permission: 'equipment.manage' };
  if ((group === 'approvals' && !['Workflow Rules', 'Delegations'].includes(label)) ||
      (group === 'assets' && ['Laptop Issue', 'Laptop Return', 'Laptop Replacement'].includes(label))) {
    return { screen: 'equipment', permission: 'equipment.request' };
  }
  if (group === 'audits') return { screen: 'audit', permission: 'audits.manage' };
  if (group === 'assets') {
    if (['All Assets', 'Asset History', 'Retired Assets'].includes(label)) return { screen: 'assets', permission: 'assets.read' };
    if (['Add Asset'].includes(label)) return { screen: 'assets', permission: 'assets.write' };
  }
  return { screen: 'status', permission: 'features.read' };
}

export const navigation = groups.map((group, index) => {
  const children: Menu[] = group.children.map((label, order) => {
    const feature = capability(group.id, label);
    const id = group.id + '-' + slug(label);
    return {
      ...feature, id, path: '/' + group.id + '/' + slug(label),
      icon: group.icon, label, parentId: group.id, order, enabled: true,
      status: feature.screen === 'status' ? moduleReadiness[id] ?? 'Planned' : 'Functional',
      visibility: feature.screen === 'status' ? 'administrators' : 'authorized',
    };
  });
  const first = children[0];
  const menu: Menu = { ...first, id: group.id, label: group.label, path: '/' + group.id, parentId: null, order: index };
  return { ...menu, children };
});

export const routes = navigation.flatMap(group => [group, ...group.children]);
export function menuForPath(path: string) {
  return path === '/' || path === '/overview' ? navigation[0].children[0] : routes.find(menu => menu.path === path);
}
export function canVisit(menu: Menu, permissions: readonly string[]) {
  return menu.enabled && permissions.includes(menu.permission);
}
export function visibleMenu(permissions: readonly string[], query = '') {
  const search = query.trim().toLowerCase();
  return navigation.flatMap(group => {
    const children = group.children.filter(menu => canVisit(menu, permissions) &&
      (group.label.toLowerCase().includes(search) || menu.label.toLowerCase().includes(search)));
    return children.length ? [{ ...group, children }] : [];
  });
}
