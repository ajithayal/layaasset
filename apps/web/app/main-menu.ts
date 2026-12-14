import { routes, type Menu, type IconName } from './navigation';

export type Entry = { key: string; label: string; route: string; icon: IconName | 'ShoppingCart'; group: string;
  permission: Menu['permission']; target?: Menu; children: Entry[] };
function entry(key: string, label: string, icon: IconName | 'ShoppingCart', group: string, targetId?: string): Entry {
  const target = routes.find(item => item.id === targetId);
  if (targetId && !target) throw new Error('Unknown menu destination ' + targetId);
  return { key, label, icon, group, route: '/' + key, target, children: [],
    permission: key === 'qr-barcode' ? 'assets.read' : key === 'allocation' ? 'assets.write' : target?.permission ?? 'features.read' };
}
export const mainMenu = [
  entry('dashboard', 'Dashboard', 'LayoutDashboard', 'Overview', 'dashboard-executive-overview'),
  entry('asset-management', 'Asset Management', 'Monitor', 'Assets & People', 'assets-all-assets'),
  entry('qr-barcode', 'QR Code & Barcode Management', 'ScanBarcode', 'Assets & People'),
  entry('employees', 'Employee Management', 'Users', 'Assets & People', 'organization-employees'),
  entry('allocation', 'Asset Allocation', 'ArrowLeftRight', 'Assets & People', 'assets-all-assets'),
  entry('inventory', 'Inventory & Stock Management', 'Boxes', 'Assets & People', 'inventory-stock-overview'),
  entry('network', 'Network & Infrastructure', 'Network', 'Infrastructure', 'network-subnets-and-cidr'),
  entry('cloud', 'Cloud & Virtual Assets', 'Server', 'Infrastructure', 'infrastructure-cloud-resources'),
  entry('software-licenses', 'Software & License Management', 'FileKey', 'Infrastructure', 'software-license-inventory'),
  entry('procurement', 'Procurement Management', 'ShoppingCart', 'Purchasing'),
  entry('invoices', 'Invoice Management', 'FileKey', 'Purchasing', 'invoices-all-invoices'),
  entry('vendors', 'Vendor Management', 'Users', 'Purchasing', 'invoices-suppliers'),
  entry('warranty-amc', 'Warranty & AMC Management', 'ShieldCheck', 'Purchasing', 'maintenance-warranties'),
  entry('maintenance', 'Maintenance Management', 'Wrench', 'Operations', 'maintenance-work-orders'),
  entry('service-desk', 'IT Service Desk', 'Headset', 'Operations', 'service-desk-all-tickets'),
  entry('approvals', 'Approval & Workflow Management', 'ClipboardCheck', 'Operations', 'approvals-pending-approvals'),
  entry('audit', 'Physical Asset Audit', 'ScanBarcode', 'Operations', 'audits-audit-schedules'),
  entry('finance', 'Asset Financial Management', 'ChartNoAxesCombined', 'Finance & Lifecycle', 'reports-financial-and-depreciation'),
  entry('disposal', 'Asset Disposal Management', 'Boxes', 'Finance & Lifecycle'),
  entry('organization', 'Organization Management', 'Users', 'Organization', 'organization-companies'),
  entry('documents', 'Document Management', 'FileKey', 'Organization'),
  entry('notifications', 'Notifications & Alerts', 'Bell', 'Platform'),
  entry('integrations', 'Automation & Integrations', 'Network', 'Platform', 'administration-integrations'),
  entry('reports', 'Reports & Analytics', 'ChartNoAxesCombined', 'Platform', 'reports-inventory-reports'),
  entry('security', 'Security & Compliance', 'ShieldCheck', 'Platform', 'administration-security-audit-log'),
  entry('admin', 'System Administration', 'Settings', 'Platform', 'system-system-health'),
];
export function mainEntry(path: string) {
  return mainMenu.find(item => item.route === path) ?? (['/', '/overview'].includes(path) ? mainMenu[0] : undefined);
}
