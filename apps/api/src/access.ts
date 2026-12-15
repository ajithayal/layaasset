export const businessRoles = ['organization-owner','ceo','sales-manager','sales-executive','pre-sales-engineer','purchase-manager','purchase-executive','store-executive','project-manager','project-engineer','service-manager','help-desk-executive','field-support-engineer','remote-support-engineer','resident-engineer','finance-manager','accountant','hr-manager','hr-executive','payroll-administrator','reporting-manager','customer','vendor'] as const;
export const roles = [...businessRoles, 'platform-admin', 'admin', 'viewer', 'super-admin', 'organization-admin', 'it-admin',
  'asset-manager', 'inventory-manager', 'finance-user', 'support-engineer', 'auditor', 'employee', 'read-only'] as const;

export type Permission = 'dashboard.read' | 'assets.read' | 'assets.write' | 'audits.manage' | 'features.read' | 'equipment.request' | 'equipment.manage' | 'invoices.manage';
type Role = typeof roles[number];
const read: readonly Permission[] = ['dashboard.read', 'assets.read'];
const desk: readonly Permission[] = [...read, 'equipment.request'];
const write: readonly Permission[] = [...desk, 'assets.write'];
const audit: readonly Permission[] = [...write, 'audits.manage', 'equipment.manage', 'invoices.manage'];
const all: readonly Permission[] = [...audit, 'features.read'];
const grants: Partial<Record<Role, readonly Permission[]>> = {
  'organization-owner':all,
  admin: all,
  'super-admin': all,
  'organization-admin': all,
  'it-admin': audit,
  'asset-manager': write,
  'inventory-manager': read,
  'finance-user': [...read, 'invoices.manage'],
  'support-engineer': read,
  auditor: read,
  employee: ['equipment.request'],
  'read-only': read,
  viewer: read,
};
export function permissionsFor(role: string): readonly Permission[] {
  return roles.includes(role as Role) ? grants[role as Role] ?? [] : [];
}
