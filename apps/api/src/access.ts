export const roles = ['admin', 'viewer', 'super-admin', 'organization-admin', 'it-admin',
  'asset-manager', 'inventory-manager', 'finance-user', 'support-engineer', 'auditor', 'employee', 'read-only'] as const;

export type Permission = 'dashboard.read' | 'assets.read' | 'assets.write' | 'audits.manage' | 'features.read';
type Role = typeof roles[number];
const read: readonly Permission[] = ['dashboard.read', 'assets.read'];
const write: readonly Permission[] = [...read, 'assets.write'];
const audit: readonly Permission[] = [...write, 'audits.manage'];
const all: readonly Permission[] = [...audit, 'features.read'];
const grants: Record<Role, readonly Permission[]> = {
  admin: all,
  'super-admin': all,
  'organization-admin': all,
  'it-admin': audit,
  'asset-manager': write,
  'inventory-manager': read,
  'finance-user': read,
  'support-engineer': read,
  auditor: read,
  employee: [],
  'read-only': read,
  viewer: read,
};
export function permissionsFor(role: string): readonly Permission[] {
  return roles.includes(role as Role) ? grants[role as Role] : [];
}
