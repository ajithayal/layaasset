import { ForbiddenException, BadRequestException } from '@nestjs/common';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Employee } from './equipment.js';

export const modules = [
  'Assets',
  'CRM',
  'Sales',
  'Purchase',
  'Inventory',
  'Projects',
  'Service Desk',
  'Contracts',
  'Finance',
  'HR',
  'Employee App',
  'Payroll',
  'Customer Portal',
  'Vendor Portal',
] as const;
export { businessRoles } from './access.js';
export const managers = ['organization-owner', 'organization-admin'];
export const label = z.string().trim().min(1).max(120);
export const mail = z.email().max(254).toLowerCase();
export const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9-]{2,29}$/);
export const licenseFields = {
  plan: z.enum(['Trial', 'Basic', 'Professional', 'Enterprise', 'Custom']),
  seats: z.number().int().min(1).max(100000),
  modules: z
    .array(z.enum(modules))
    .min(1)
    .max(modules.length)
    .transform((items) => [...new Set(items)]),
  expires: z.iso.date(),
};
export const provision = z.strictObject({
  name: label,
  code,
  admin: mail,
  contact: label,
  phone: label,
  address: label,
  city: label,
  country: label,
  industry: label,
  ...licenseFields,
});
export type Tenant = z.infer<typeof provision> & {
  org: string;
  state: 'Pending' | 'Active' | 'Suspended' | 'Revoked';
  used: number;
  created: Date;
  fence?: { latitude: number; longitude: number; radius: number };
  license: string;
  activated?: Date;
  revision: number;
};
export type Identity = {
  org: string;
  role: string;
  email: string;
  access?: string | null;
  companyId?: string | null;
  siteId?: string | null;
};
export const table = <T extends mongoose.mongo.Document = mongoose.mongo.Document>(name: string) =>
  mongoose.connection.db!.collection<T>(name);
export const tenants = () => table<Tenant>('organizations');
export const isManaged = (org: string) => org.startsWith('org-') && /^org-[a-f0-9]{32}$/.test(org);
export const expired = (t: Tenant) => Date.parse(t.expires + 'T23:59:59.999Z') < Date.now();
export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new BadRequestException('Check ' + (result.error.issues[0]?.path.join('.') || 'request fields'));
  return result.data;
}
export async function checkAccess(user: Identity, asset = false) {
  if (!isManaged(user.org)) return;
  const t = await tenants().findOne({ org: user.org });
  if (
    !t ||
    t.state !== 'Active' ||
    expired(t) ||
    user.access !== 'Active' ||
    (asset && !t.modules.includes('Assets'))
  )
    throw new ForbiddenException('Account or subscription unavailable');
  if (
    (user.role === 'customer' && !t.modules.includes('Customer Portal')) ||
    (user.role === 'vendor' && !t.modules.includes('Vendor Portal'))
  )
    throw new ForbiddenException();
  if (!managers.includes(user.role) && !['customer', 'vendor'].includes(user.role)) {
    if (
      !(await Employee.exists({ org: user.org, email: user.email, status: 'active' })) ||
      (user.role === 'employee' && !t.modules.includes('Employee App'))
    )
      throw new ForbiddenException('Employee access unavailable');
  }
  return t;
}
export async function log(
  session: mongoose.ClientSession,
  org: string,
  actor: string,
  event: string,
  target: string,
) {
  await table('enterprise_audit').insertOne({ org, actor, event, target, at: new Date() }, { session });
}
export async function initializeEnterprise() {
  await Promise.all([
    tenants().createIndex({ code: 1 }, { unique: true }),
    tenants().createIndex({ org: 1 }, { unique: true }),
    tenants().createIndex({ license: 1 }, { unique: true }),
    table('invitations').createIndex({ hash: 1 }, { unique: true }),
    table('invitations').createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
    table('enterprise_audit').createIndex({ org: 1, at: -1 }),
    table('mail_queue').createIndex({ status: 1, next: 1 }),
    table('expiry_notices').createIndex({ org: 1, expires: 1, days: 1 }, { unique: true }),
    table('mail_settings').createIndex({ type: 1 }, { unique: true }),
    table('business').createIndex(
      { org: 1, person: 1, payMonth: 1 },
      { unique: true, partialFilterExpression: { payMonth: { $type: 'string' } } },
    ),
    table('business').createIndex({ org: 1, kind: 1, at: -1 }),
    table('business').createIndex({ org: 1, ref: 1 }, { unique: true }),
    table('workdays').createIndex({ org: 1, email: 1, day: 1 }, { unique: true }),
    table('workdays').createIndex(
      { org: 1, email: 1 },
      { unique: true, partialFilterExpression: { open: true } },
    ),
  ]);
}
