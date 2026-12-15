import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { actor, derivePassword, enforceOrigin, Session, User } from './main.js';
import { Employee } from './equipment.js';
import {
  businessRoles,
  code,
  expired,
  isManaged,
  label,
  licenseFields,
  log,
  mail,
  managers,
  modules,
  provision,
  table,
  tenants,
  validate,
  type Tenant,
} from './tenant.js';
import { cancel, hash, invite, notifyPlatform, queue, sandbox, seal, transport } from './outbox.js';

const random = () => randomBytes(16).toString('hex');
const staffRoles = [
  'employee',
  'organization-admin',
  'inventory-manager',
  'auditor',
  'it-admin',
  'asset-manager',
  ...businessRoles.filter((r) => r !== 'organization-owner'),
] as const;
const staff = z.strictObject({
  name: label,
  email: mail,
  employeeId: label,
  department: label,
  site: label,
  designation: label,
  role: z.enum(staffRoles),
  manager: mail.optional(),
});
const invalid = () => new BadRequestException('Invitation invalid, expired or already used');
async function transaction<T>(fn: (s: mongoose.ClientSession) => Promise<T>) {
  try {
    return await mongoose.connection.transaction(fn);
  } catch (err) {
    if ((err as { code?: number }).code === 11000)
      throw new ConflictException('An identifier is already in use');
    throw err;
  }
}
async function platform(cookie: string) {
  const u = await actor(cookie);
  if (u.role !== 'platform-admin' || isManaged(u.org)) throw new ForbiddenException();
  return u;
}
export async function workspace(cookie: string, admin = false) {
  const user = await actor(cookie);
  if (!isManaged(user.org) || user.companyId || user.siteId || (admin && !managers.includes(user.role)))
    throw new ForbiddenException();
  const t = await tenants().findOne({ org: user.org, state: 'Active' });
  if (!t || expired(t)) throw new ForbiddenException();
  return { user, t };
}
async function newUser(
  session: mongoose.ClientSession,
  t: Tenant,
  email: string,
  role: (typeof staffRoles)[number] | 'organization-owner',
  hold = false,
) {
  await User.create(
    [
      {
        org: t.org,
        email,
        role,
        password: random() + ':' + random().repeat(4),
        access: hold ? 'Not released' : 'Invited',
      },
    ],
    { session },
  );
  if (!hold) await invite(session, t, email);
}
@Controller('api/v1/enterprise')
export class EnterpriseController {
  @Get('platform')
  async list(@Headers('cookie') cookie: string) {
    await platform(cookie);
    const cfg = await table('mail_settings').findOne({ type: 'default' }, { projection: { enabled: 1 } });
    return {
      modules,
      configured: !!cfg,
      enabled: !!cfg?.enabled,
      sandbox: sandbox(),
      organizations: (await tenants().find().sort({ created: -1 }).toArray()).map((t) => ({
        ...t,
        license: '•••• ' + t.license.slice(-6),
        expired: expired(t),
      })),
      audit: await table('enterprise_audit').find().sort({ at: -1 }).limit(100).toArray(),
      jobs: await table('mail_queue')
        .find({}, { projection: { to: 1, subject: 1, created: 1, status: 1, attempts: 1 } })
        .sort({ created: -1 })
        .limit(100)
        .toArray(),
    };
  }
  @Post('organizations')
  async create(@Headers('cookie') cookie: string, @Headers('origin') origin: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const u = await platform(cookie),
      input = validate(provision, body);
    const t: Tenant = {
      ...input,
      org: 'org-' + random(),
      created: new Date(),
      license: random(),
      used: 1,
      state: 'Pending',
      revision: 0,
    };
    if (expired(t)) throw new BadRequestException('Choose a current or future expiration');
    return transaction(async (session) => {
      await tenants().insertOne({ ...t }, { session });
      await newUser(session, t, t.admin, 'organization-owner');
      await notifyPlatform(session, t);
      await log(session, t.org, u.email, 'Organization created', t.code);
      return { org: t.org, code: t.code };
    });
  }
  @Post('license')
  async license(@Headers('cookie') cookie: string, @Headers('origin') origin: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const u = await platform(cookie);
    const input = validate(
      z.strictObject({
        code,
        revision: z.number().int(),
        action: z.enum(['Update', 'Suspend', 'Resume', 'Revoke', 'Resend']),
        terms: z.strictObject(licenseFields).optional(),
      }),
      body,
    );
    return transaction(async (session) => {
      const t = await tenants().findOne({ code: input.code, revision: input.revision }, { session });
      if (!t || t.state === 'Revoked') throw new ConflictException('License changed or revoked');
      const { action, terms } = input;
      if (action === 'Update') {
        if (!terms || terms.seats < t.used) throw new BadRequestException('Check terms and allocated seats');
        Object.assign(t, terms);
      } else if (action === 'Resend' && t.state === 'Pending' && !expired(t))
        await invite(session, t, t.admin);
      else if (action === 'Suspend' && t.state === 'Active') t.state = 'Suspended';
      else if (action === 'Resume' && t.state === 'Suspended' && !expired(t)) t.state = 'Active';
      else if (action === 'Revoke') {
        t.state = 'Revoked';
        await table('invitations').deleteMany({ org: t.org }, { session });
      } else throw new ConflictException('Invalid license change');
      t.revision++;
      await tenants().replaceOne({ _id: t._id }, t, { session });
      if (t.state === 'Suspended' || t.state === 'Revoked' || expired(t)) {
        const ids = await User.find({ org: t.org }).session(session).distinct('_id');
        await Session.deleteMany({ user: mongoose.trusted({ $in: ids }) }, { session });
      }
      await log(session, t.org, u.email, 'License ' + action, t.code);
      if (action !== 'Resend')
        await queue(
          session,
          t.org,
          t.admin,
          'LayaAsset subscription update',
          t.name + ' • ' + t.state + ' • ' + t.plan + ' through ' + t.expires,
        );
      return { state: t.state };
    });
  }
  @Post('activate')
  async activate(@Headers('origin') origin: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const input = validate(
      z.strictObject({
        token: z.string().regex(/^[a-f0-9]{64}$/),
        password: z
          .string()
          .min(12)
          .max(128)
          .regex(/[A-Z]/)
          .regex(/[a-z]/)
          .regex(/[0-9]/)
          .regex(/[^a-zA-Z0-9]/),
        accept: z.literal(true),
      }),
      body,
    );
    const filter = { hash: hash(input.token), expires: { $gt: new Date() } };
    if (!(await table('invitations').findOne(filter))) throw invalid();
    const salt = random(),
      password = salt + ':' + (await derivePassword(input.password, salt)).toString('hex');
    return transaction(async (session) => {
      const token = await table('invitations').findOneAndDelete(
        { ...filter, expires: { $gt: new Date() } },
        { session },
      );
      if (!token) throw invalid();
      const t = await tenants().findOne({ org: token.org }, { session });
      if (!t || expired(t) || !(t.state === 'Active' || (t.state === 'Pending' && t.admin === token.to)))
        throw invalid();
      const u = await User.findOneAndUpdate(
        { org: t.org, email: token.to, access: 'Invited' },
        { password, access: 'Active' },
        { session },
      );
      if (!u || (u.role === 'employee' && !t.modules.includes('Employee App'))) throw invalid();
      await Session.deleteMany({ user: u._id }, { session });
      await tenants().updateOne(
        { org: t.org },
        { $set: { state: 'Active', activated: t.activated || new Date() }, $inc: { revision: 1 } },
        { session },
      );
      await log(session, t.org, u.email, 'Account activated', t.code);
      await queue(
        session,
        t.org,
        u.email,
        'LayaAsset account activated',
        'Sign in at ' + process.env.APP_ORIGIN + '/org/' + t.code + '/login',
      );
      return { code: t.code };
    });
  }
  @Get('people')
  async people(@Headers('cookie') cookie: string) {
    const { t } = await workspace(cookie, true);
    const people = await Employee.find({ org: t.org }).sort({ employeeId: 1 }).lean();
    const accounts = await User.find({ org: t.org }).select('email role access').lean();
    const byEmail = new Map(accounts.map((a) => [a.email, a]));
    return {
      roles: staffRoles,
      people: people.map((p) => ({
        ...p,
        role: byEmail.get(p.email)?.role,
        access: byEmail.get(p.email)?.access,
      })),
    };
  }
  @Post('people')
  async add(@Headers('cookie') cookie: string, @Headers('origin') origin: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const { t, user } = await workspace(cookie, true);
    const input = validate(staff, body);
    const external = input.role === 'customer' || input.role === 'vendor';
    const required = external ? (input.role === 'customer' ? 'Customer Portal' : 'Vendor Portal') : 'HR';
    return transaction(async (session) => {
      if (
        !(await tenants().findOneAndUpdate(
          { org: t.org, revision: t.revision, modules: required, used: { $lt: t.seats } },
          { $inc: { used: 1, revision: 1 } },
          { session },
        ))
      )
        throw new ConflictException('Check license, seats or refresh the organization');
      if (
        input.manager &&
        !(await User.exists({
          org: t.org,
          email: input.manager,
          role: mongoose.trusted({
            $in: ['organization-owner', 'organization-admin', 'reporting-manager', 'hr-manager'] as const,
          }),
        }).session(session))
      )
        throw new BadRequestException('Unknown manager');
      await newUser(session, t, input.email, input.role, input.role === 'employee');
      if (!external)
        await Employee.create(
          [{ ...input, manager: input.manager || user.email, org: t.org, company: t.name }],
          { session },
        );
      await log(session, t.org, user.email, 'Added ' + input.role, input.email);
      return { ok: true };
    });
  }
  @Post('release')
  async release(@Headers('cookie') cookie: string, @Headers('origin') origin: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const { t, user } = await workspace(cookie, true);
    const { emails, action } = validate(
      z.strictObject({
        emails: z.array(mail).min(1).max(500),
        action: z.enum(['Release', 'Revoke', 'Force logout', 'Resend']),
      }),
      body,
    );
    if (!t.modules.includes('Employee App') || !t.modules.includes('HR')) throw new ForbiddenException();
    const org = t.org;
    return transaction(async (session) => {
      for (const email of new Set(emails)) {
        const account = await User.findOne({ org, email, role: 'employee' }).session(session);
        if (!account || !(await Employee.exists({ org, email, status: 'active' }).session(session)))
          throw new ConflictException('Select active employees only');
        if (action === 'Release' && ['Invited', 'Active'].includes(account.access || '')) continue;
        if (action === 'Resend' && account.access !== 'Invited')
          throw new ConflictException('Invitation required');
        if (action !== 'Force logout') {
          account.access = action === 'Revoke' ? 'Revoked' : 'Invited';
          await account.save({ session });
          if (action === 'Revoke') await cancel(session, org, email);
          else await invite(session, t, email);
        }
        await Session.deleteMany({ user: account._id }, { session });
        await log(session, org, user.email, 'App ' + action, email);
      }
      return { ok: true };
    });
  }
  @Post('mail')
  async mail(@Headers('cookie') cookie: string, @Headers('origin') origin: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const u = await platform(cookie);
    const input = validate(
      z.discriminatedUnion('action', [
        z.strictObject({ action: z.literal('Save'), password: z.string().trim().min(12).max(128) }),
        z.strictObject({ action: z.literal('Retry'), id: z.string().regex(/^[a-f0-9]{24}$/) }),
        z.strictObject({ action: z.enum(['Test', 'Verify', 'Disable', 'Enable']) }),
      ]),
      body,
    );
    if (input.action === 'Verify') {
      try {
        const client = await transport();
        if (sandbox()) {
          await client.sendMail({ to: u.email, subject: 'Sandbox check', text: 'Local render test' });
        } else if (!(await client.verify())) {
          throw new ServiceUnavailableException();
        }
      } catch {
        throw new ServiceUnavailableException('Connection unavailable');
      }
    }
    return transaction(async (session) => {
      const cfg = table('mail_settings');
      if (input.action === 'Save')
        await cfg.updateOne(
          { type: 'default' },
          { $set: { secret: seal(input.password, 'smtp'), enabled: true } },
          { upsert: true, session },
        );
      if (input.action === 'Enable' || input.action === 'Disable')
        await cfg.updateOne(
          { type: 'default' },
          { $set: { enabled: input.action === 'Enable' } },
          { session },
        );
      if (input.action === 'Test')
        await queue(session, u.org, u.email, 'LayaAsset delivery check', 'Mail service test');
      if (
        input.action === 'Retry' &&
        !(
          await table('mail_queue').updateOne(
            { _id: new mongoose.Types.ObjectId(input.id), status: 'Failed' },
            { $set: { status: 'Queued', next: new Date(), attempts: 0 } },
            { session },
          )
        ).modifiedCount
      )
        throw new ConflictException('Only failed jobs may be retried');
      await log(session, u.org, u.email, 'Mail ' + input.action, 'Delivery');
      return { ok: true };
    });
  }
}
