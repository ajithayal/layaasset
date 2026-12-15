import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Post,
} from '@nestjs/common';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { Employee } from './equipment.js';
import { enforceOrigin, User } from './main.js';
import { workspace } from './enterprise.js';
import { label, log, mail, managers, table, validate, type Tenant, type Identity } from './tenant.js';
import { queue } from './outbox.js';

type Rule = {
  module: Tenant['modules'][number];
  roles: string;
  parent?: string;
  amount?: boolean;
  quantity?: boolean;
  approval?: boolean;
  personal?: boolean;
  partner?: 'customer' | 'vendor';
};
const sales = 'sales-manager sales-executive pre-sales-engineer',
  buy = 'purchase-manager purchase-executive',
  store = 'inventory-manager store-executive',
  finance = 'finance-manager accountant';
const service =
  'service-manager help-desk-executive field-support-engineer remote-support-engineer resident-engineer';
const project = 'project-manager project-engineer',
  hr = 'hr-manager hr-executive reporting-manager';
export const flow: Record<string, Rule> = {
  Leads: { module: 'CRM', roles: sales },
  Customers: { module: 'CRM', roles: sales, parent: 'Leads', partner: 'customer' },
  Opportunities: { module: 'CRM', roles: sales, parent: 'Customers' },
  Products: { module: 'Inventory', roles: store, amount: true },
  Services: { module: 'Sales', roles: sales, amount: true },
  Vendors: { module: 'Purchase', roles: buy, partner: 'vendor' },
  Requirements: { module: 'CRM', roles: sales, parent: 'Opportunities' },
  BOM: { module: 'Sales', roles: sales, parent: 'Requirements', quantity: true },
  Quotations: { module: 'Sales', roles: sales, parent: 'BOM', amount: true, approval: true },
  'Customer PO': { module: 'Sales', roles: sales, parent: 'Quotations' },
  'Sales orders': { module: 'Sales', roles: sales, parent: 'Customer PO' },
  'Purchase orders': {
    module: 'Purchase',
    roles: buy,
    parent: 'Sales orders',
    amount: true,
    approval: true,
    partner: 'vendor',
  },
  Receipts: { module: 'Inventory', roles: store, parent: 'Purchase orders' },
  Allocations: { module: 'Inventory', roles: store, parent: 'Receipts' },
  Deliveries: { module: 'Inventory', roles: store, parent: 'Allocations' },
  Projects: { module: 'Projects', roles: project, parent: 'Deliveries' },
  Installation: { module: 'Projects', roles: project, parent: 'Projects' },
  'Service reports': { module: 'Service Desk', roles: service, parent: 'Installation' },
  Acceptance: { module: 'Service Desk', roles: service, parent: 'Service reports' },
  Invoices: { module: 'Finance', roles: finance, parent: 'Acceptance' },
  Payments: { module: 'Finance', roles: finance, parent: 'Invoices' },
  AMC: { module: 'Contracts', roles: service, parent: 'Payments' },
  FMS: { module: 'Contracts', roles: service },
  Tickets: { module: 'Service Desk', roles: service },
  Visits: { module: 'Service Desk', roles: service, parent: 'Tickets' },
  Tasks: { module: 'Projects', roles: project },
  Leave: { module: 'HR', roles: hr, personal: true, approval: true, quantity: true },
  Expenses: { module: 'HR', roles: hr, personal: true, approval: true, amount: true },
  'On duty': { module: 'HR', roles: hr, personal: true, approval: true },
  'Daily reports': { module: 'HR', roles: hr, personal: true, quantity: true },
  Recruitment: { module: 'HR', roles: hr },
  Performance: { module: 'HR', roles: hr, personal: true },
  Payroll: {
    module: 'Payroll',
    roles: 'payroll-administrator hr-manager',
    amount: true,
    personal: true,
    approval: true,
  },
};
const external = (role: string) => ['customer', 'vendor'].includes(role);
const personalKinds = ['Leave', 'Expenses', 'Daily reports', 'On duty', 'Tickets'];
const reference = z.string().regex(/^[0-9a-f]{16}$/);
const create = z.strictObject({
  kind: label,
  title: label,
  notes: z.string().trim().max(1500).optional(),
  parent: reference.optional(),
  product: reference.optional(),
  person: mail.optional(),
  partner: mail.optional(),
  quantity: z.number().int().positive().max(100000).optional(),
  amount: z.number().int().positive().max(1000000000).optional(),
  date: z.iso.date().optional(),
});
function ruleFor(t: Tenant, user: Identity, kind: string) {
  const rule = Object.hasOwn(flow, kind) ? flow[kind] : undefined;
  if (!rule || !t.modules.includes(rule.module)) return;
  const role = user.role,
    admin = managers.includes(role);
  const assigned = rule.roles.split(' ').includes(role);
  const partner = external(role);
  const own = partner
    ? (role === 'customer'
        ? [
            'Quotations',
            'Customer PO',
            'Sales orders',
            'Deliveries',
            'Tickets',
            'Invoices',
            'Acceptance',
            'AMC',
          ]
        : ['Purchase orders', 'Receipts']
      ).includes(kind)
    : [...personalKinds, 'Tasks', 'Visits', 'Payroll', 'Performance'].includes(kind);
  const wide = admin || assigned || (['ceo', 'auditor'].includes(role) && !rule.personal);
  if (!wide && !own) return;
  const write =
    admin ||
    assigned ||
    (!partner && personalKinds.includes(kind) && !['ceo', 'auditor'].includes(role)) ||
    (role === 'customer' && kind === 'Tickets');
  const approve = !!rule.approval && (admin || (assigned && role.endsWith('-manager')));
  return { kind, ...rule, wide, write, approve };
}
const data = () => table('business');
const days = () => table('workdays');
const day = (d: Date) => new Date(d.getTime() + 19800000).toISOString().slice(0, 10);
function scope(user: Identity, wide: boolean) {
  if (wide) return {};
  if (external(user.role)) return { [user.role]: user.email };
  return { person: user.email };
}
const activity = ['Tickets', 'Visits', 'Tasks'];
@Controller('api/v1/enterprise')
export class OperationsController {
  @Get('overview')
  async overview(@Headers('cookie') cookie: string) {
    const { t, user } = await workspace(cookie);
    const org = t.org,
      admin = managers.includes(user.role);
    const rules = Object.keys(flow).flatMap((k) => ruleFor(t, user, k) ?? []);
    const records = await Promise.all(
      rules.map(async (r) => {
        const match = { org, kind: r.kind, ...scope(user, r.wide) };
        const rows = await data()
          .find(match, {
            projection: {
              _id: 0,
              org: 0,
              ...(!['Purchase orders', 'Receipts'].includes(r.kind) && { cost: 0 }),
              ...([
                'Purchase orders',
                'Receipts',
                'Allocations',
                'Deliveries',
                'Projects',
                'Installation',
                'Service reports',
                'Acceptance',
                'AMC',
              ].includes(r.kind) && { amount: 0 }),
              ...(external(user.role) && {
                notes: 0,
                actor: 0,
                person: 0,
                vendor: 0,
                customer: 0,
                decidedBy: 0,
                decision: 0,
                ...(user.role === 'vendor' ? { amount: 0 } : { cost: 0 }),
              }),
            },
          })
          .sort({ at: -1 })
          .limit(500)
          .toArray();
        return { kind: r.kind, rows, count: await data().countDocuments(match) };
      }),
    );
    const profile = await Employee.findOne({ org, email: user.email }).lean();
    const mobile = !!profile && t.modules.includes('Employee App');
    const team = t.modules.includes('HR') && (admin || ['hr-manager', 'hr-executive'].includes(user.role));
    const attendance =
      team || mobile
        ? await days()
            .find({ org, ...(!team && { email: user.email }) })
            .sort({ start: -1 })
            .limit(500)
            .toArray()
        : [];
    const audit =
      admin || user.role === 'auditor'
        ? await table('enterprise_audit').find({ org }).sort({ at: -1 }).limit(100).toArray()
        : [];
    return {
      fence: t.fence,
      org: t.name,
      code: t.code,
      plan: t.plan,
      expires: t.expires,
      used: t.used,
      seats: t.seats,
      modules: t.modules,
      admin,
      rules,
      records,
      profile,
      mobile,
      attendance,
      audit,
      day: day(new Date()),
    };
  }
  @Post('records')
  async record(@Headers('cookie') cookie: string, @Headers('origin') origin: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const { user, t } = await workspace(cookie),
      org = t.org;
    const input = validate(create, body),
      kind = input.kind;
    const rule = ruleFor(t, user, kind);
    if (!rule?.write) throw new ForbiddenException();
    if (
      !!rule.amount !== !!input.amount ||
      !!rule.quantity !== !!input.quantity ||
      !!rule.parent !== !!input.parent ||
      (kind === 'BOM') !== !!input.product ||
      (!rule.partner && input.partner)
    )
      throw new BadRequestException('Check required fields');
    const ref = randomBytes(8).toString('hex'),
      actor = user.email;
    return mongoose.connection.transaction(async (session) => {
      const parent = rule.parent
        ? await data().findOne(
            {
              org,
              kind: rule.parent,
              ref: input.parent,
              status: kind === 'Visits' ? { $in: ['Ready', 'In progress'] } : 'Ready',
            },
            { session },
          )
        : null;
      if (rule.parent && (!parent || !t.modules.includes(flow[rule.parent].module)))
        throw new ConflictException('Select an approved, unused source');
      if (parent && kind !== 'Visits')
        await data().updateOne(
          { _id: parent._id, org },
          { $set: { status: 'Processed', next: ref } },
          { session },
        );
      const partner = input.partner;
      if (partner && !(await User.exists({ org, email: partner, role: rule.partner }).session(session)))
        throw new BadRequestException('Unknown portal account');
      const person = rule.wide && input.person ? input.person : actor;
      if (
        (person !== actor || kind === 'Payroll') &&
        !(await Employee.exists({ org, email: person, status: 'active' }).session(session))
      )
        throw new BadRequestException('Unknown employee');
      const product = input.product || parent?.product,
        quantity = input.quantity || parent?.quantity;
      if (
        kind === 'BOM' &&
        (!t.modules.includes('Inventory') ||
          !(await data().findOne({ org, kind: 'Products', ref: product }, { session })))
      )
        throw new BadRequestException('Choose an inventory product');
      if (['Receipts', 'Allocations'].includes(kind)) {
        const result = await data().updateOne(
          {
            org,
            kind: 'Products',
            ref: product,
            ...(kind === 'Allocations' && { stock: { $gte: quantity } }),
          },
          { $inc: { stock: kind === 'Receipts' ? quantity : -quantity } },
          { session },
        );
        if (!result.modifiedCount) throw new ConflictException('Insufficient inventory');
      }
      let amount = kind === 'Purchase orders' ? parent?.amount : input.amount || parent?.amount;
      let hours: number | undefined;
      if (kind === 'Payroll') {
        if (!input.date || !t.modules.includes('HR')) throw new BadRequestException('Choose pay month');
        const month = input.date.slice(0, 7);
        const shifts = await days()
          .find({ org, email: person, day: { $regex: '^' + month }, open: false }, { session })
          .toArray();
        hours = shifts.reduce((n, s) => n + s.duration, 0) / 3600000;
        amount = Math.round(hours * input.amount!);
        if (!amount) throw new BadRequestException('No payable hours');
        if (
          await data().findOne(
            { org, kind, person, date: { $regex: '^' + month }, status: { $ne: 'Rejected' } },
            { session },
          )
        )
          throw new ConflictException('Payroll already exists');
        await days().updateMany(
          { org, email: person, day: { $regex: '^' + month }, open: false },
          { $set: { payroll: ref } },
          { session },
        );
      }
      const customer =
        user.role === 'customer' ? actor : rule.partner === 'customer' ? partner : parent?.customer;
      const vendor = rule.partner === 'vendor' ? partner : parent?.vendor;
      const row = {
        org,
        ref,
        kind,
        ...(kind === 'Payroll' && { payMonth: input.date!.slice(0, 7) }),
        title: input.title,
        notes: input.notes,
        date: input.date,
        at: new Date(),
        actor,
        person,
        customer,
        vendor,
        parent: input.parent,
        quantity,
        product,
        amount,
        hours,
        cost: kind === 'Purchase orders' ? input.amount : parent?.cost,
        ...(kind === 'Products' && { stock: 0 }),
        status: rule.approval ? 'Pending' : 'Ready',
      };
      await data().insertOne(row, { session });
      await log(session, org, actor, 'Created ' + kind, ref);
      if (rule.approval) await queue(session, org, t.admin, 'Approval requested', kind + ' • ' + ref);
      return { ref };
    });
  }
  @Post('decision')
  async decision(
    @Headers('cookie') cookie: string,
    @Headers('origin') origin: string,
    @Body() body: unknown,
  ) {
    enforceOrigin(origin);
    const { user, t } = await workspace(cookie),
      org = t.org;
    const { kind, ref, action, reason } = validate(
      z.strictObject({
        kind: label,
        ref: reference,
        action: z.enum(['Approve', 'Reject', 'Start', 'Complete']),
        reason: label,
      }),
      body,
    );
    const r = ruleFor(t, user, kind),
      approval = ['Approve', 'Reject'].includes(action);
    if (
      !r ||
      (!approval && ((!r.wide && kind === 'Tickets') || ['ceo', 'auditor'].includes(user.role))) ||
      (approval ? !r.approve : !activity.includes(kind) || external(user.role))
    )
      throw new ForbiddenException();
    const status = approval ? 'Pending' : action === 'Start' ? 'Ready' : 'In progress';
    const next = { Approve: 'Ready', Reject: 'Rejected', Start: 'In progress', Complete: 'Completed' }[
      action
    ];
    return mongoose.connection.transaction(async (session) => {
      const row = await data().findOneAndUpdate(
        { org, ref, kind, status, ...scope(user, r.wide), ...(approval && { actor: { $ne: user.email } }) },
        {
          $set: { status: next, decision: reason, decidedBy: user.email },
          ...(action === 'Reject' && kind === 'Payroll' && { $unset: { payMonth: '' } }),
        },
        { session },
      );
      if (!row) throw new ConflictException('Check status and use an independent approver');
      await log(session, org, user.email, action + ' ' + kind, ref);
      await queue(session, org, row.person, 'LayaAsset ' + kind + ' update', ref + ' • ' + next);
      return { status: next };
    });
  }
  @Post('attendance-policy')
  async policy(@Headers('cookie') cookie: string, @Headers('origin') origin: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const { user, t } = await workspace(cookie, true);
    if (!t.modules.includes('HR')) throw new ForbiddenException();
    const { fence } = validate(
      z.strictObject({
        fence: z
          .strictObject({
            latitude: z.number().min(-90).max(90),
            longitude: z.number().min(-180).max(180),
            radius: z.number().int().min(25).max(50000),
          })
          .nullable(),
      }),
      body,
    );
    return mongoose.connection.transaction(async (session) => {
      await table('organizations').updateOne(
        { org: t.org },
        { ...(fence ? { $set: { fence } } : { $unset: { fence: '' } }), $inc: { revision: 1 } },
        { session },
      );
      await log(
        session,
        t.org,
        user.email,
        'Attendance policy',
        fence ? 'Office radius ' + fence.radius + ' m' : 'Location optional',
      );
      return { ok: true };
    });
  }
  @Post('punch')
  async punch(@Headers('cookie') cookie: string, @Headers('origin') origin: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const { user, t } = await workspace(cookie),
      org = t.org,
      email = user.email;
    if (!t.modules.includes('Employee App') || !(await Employee.exists({ org, email, status: 'active' })))
      throw new ForbiddenException();
    const { action, latitude, longitude } = validate(
      z.strictObject({
        action: z.enum(['In', 'Out', 'Break', 'Resume']),
        latitude: z.number().min(-90).max(90).optional(),
        longitude: z.number().min(-180).max(180).optional(),
      }),
      body,
    );
    if (t.fence) {
      if (latitude == null || longitude == null)
        throw new BadRequestException('Location required by attendance policy');
      const rad = Math.PI / 180;
      const a =
        Math.sin(((latitude - t.fence.latitude) * rad) / 2) ** 2 +
        Math.cos(latitude * rad) *
          Math.cos(t.fence.latitude * rad) *
          Math.sin(((longitude - t.fence.longitude) * rad) / 2) ** 2;
      if (12742000 * Math.asin(Math.sqrt(Math.min(1, a))) > t.fence.radius)
        throw new ForbiddenException('Outside the attendance area');
    }
    const now = new Date(),
      today = day(now);
    try {
      return await mongoose.connection.transaction(async (session) => {
        const shift = await days().findOne({ org, email, open: true }, { session });
        const event = { action, at: now, latitude, longitude };
        if (action === 'In' && !shift)
          await days().insertOne(
            { org, email, day: today, open: true, start: now, paused: null, rest: 0, events: [event] },
            { session },
          );
        else if (shift && action !== 'In' && (action === 'Resume') === !!shift.paused) {
          const rest = shift.rest + (shift.paused ? now.getTime() - shift.paused.getTime() : 0);
          const end =
            action === 'Out'
              ? { open: false, end: now, duration: now.getTime() - shift.start.getTime() - rest }
              : {};
          await days().updateOne(
            { _id: shift._id, org, email },
            {
              $set: {
                rest,
                ...end,
                paused: action === 'Break' ? now : null,
                events: [...shift.events, event],
              },
            },
            { session },
          );
        } else throw new ConflictException('Invalid attendance change');
        await log(session, org, email, 'Punch ' + action, today);
        return { ok: true };
      });
    } catch (e) {
      if ((e as { code?: number }).code === 11000) throw new ConflictException('Already punched in today');
      throw e;
    }
  }
}
