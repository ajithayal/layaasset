import 'reflect-metadata';
import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get,
  Headers, Module, NotFoundException, Param, Post, Res, UnauthorizedException,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import mongoose, { Schema } from 'mongoose';
import { z } from 'zod';
import { canTransition, statuses } from './lifecycle.js';

import { permissionsFor, roles, type Permission } from './access.js';
import { Audit, auditDetails, changeAudit } from './audit.js';

const org = { type: String, required: true };
const User = mongoose.model('User', new Schema({
  org, email: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: roles, required: true },
}));
const Session = mongoose.model('Session', new Schema({
  digest: { type: String, unique: true, required: true },
  user: { type: Schema.Types.ObjectId, required: true },
  expires: { type: Date, required: true, expires: 0 },
}));
const assetSchema = new Schema({
  org, tag: { type: String, required: true }, name: { type: String, required: true },
  category: { type: String, required: true }, location: String, serial: String,
  status: { type: String, enum: statuses, required: true, default: 'available' },
  assignee: String,
}, { timestamps: true });
assetSchema.index({ org: 1, tag: 1 }, { unique: true });
const Asset = mongoose.model('Asset', assetSchema);
const Counter = mongoose.model('Counter', new Schema({ _id: String, sequence: Number }));
const History = mongoose.model('AssetHistory', new Schema({
  org, asset: { type: Schema.Types.ObjectId, required: true }, previous: String,
  status: String, previousAssignee: String, assignee: String, reason: String, actor: String,
}, { timestamps: true }));
History.schema.index({ org: 1, asset: 1, createdAt: -1 });

function derivePassword(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, (error, derived) => {
      if (error) reject(error);
      else resolve(derived);
    });
  });
}
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const text = z.string().trim().min(1).max(120);
const email = z.email().max(254).transform(value => value.toLowerCase());
const loginBody = z.strictObject({ email, password: z.string().min(1).max(256) });
const assetBody = z.strictObject({
  name: text, category: text, location: text.optional(), serial: text.optional(),
});
const transitionBody = z.strictObject({
  status: z.enum(statuses), expected: z.enum(statuses), reason: text, assignee: email.optional(),
});
function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) throw new BadRequestException('Invalid request fields');
  return result.data;
}

const cookieName = process.env.COOKIE_SECURE === 'true' ? '__Host-layaasset' : 'layaasset';
function cookie(value: string, age: number) {
  return cookieName + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age
    + (process.env.COOKIE_SECURE === 'true' ? '; Secure' : '');
}
function tokenFrom(header?: string) {
  const entry = header?.split(';').map(part => part.trim())
    .find(part => part.startsWith(cookieName + '='));
  const value = entry?.slice(cookieName.length + 1);
  return value && /^[a-f0-9]{64}$/.test(value) ? value : undefined;
}
async function actor(header?: string, permission?: Permission) {
  const token = tokenFrom(header);
  if (!token) throw new UnauthorizedException();
  const session = await Session.findOne({ digest: digest(token), expires: mongoose.trusted({ $gt: new Date() }) });
  const user = session && await User.findById(session.user);
  if (!user) throw new UnauthorizedException();
  if (permission && !permissionsFor(user.role).includes(permission)) throw new ForbiddenException();
  return user;
}
function enforceOrigin(origin?: string) {
  if (!origin || origin !== process.env.APP_ORIGIN) throw new ForbiddenException('Origin rejected');
}
type Reply = { header(name: string, value: string): void };

@Controller('api/v1')
class ApiController {
  @Get('health')
  async health() {
    await mongoose.connection.db!.admin().ping();
    return { status: 'ok' };
  }

  @Post('auth/login')
  async login(@Headers('origin') origin: string, @Body() body: unknown,
              @Res({ passthrough: true }) reply: Reply) {
    enforceOrigin(origin);
    const input = parse(loginBody, body);
    const user = await User.findOne({ email: input.email }).select('+password');
    const [salt, stored] = (user?.password ?? '0'.repeat(32) + ':' + '0'.repeat(128)).split(':');
    const actual = await derivePassword(input.password, salt);
    if (!timingSafeEqual(actual, Buffer.from(stored, 'hex')) || !user) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const token = randomBytes(32).toString('hex');
    const age = 8 * 60 * 60;
    await Session.create({ digest: digest(token), user: user._id, expires: new Date(Date.now() + age * 1000) });
    reply.header('Set-Cookie', cookie(token, age));
    return { email: user.email, role: user.role, permissions: permissionsFor(user.role) };
  }

  @Get('auth/me')
  async me(@Headers('cookie') header?: string) {
    const user = await actor(header);
    return { email: user.email, role: user.role, permissions: permissionsFor(user.role) };
  }

  @Post('auth/logout')
  async logout(@Headers('origin') origin: string, @Headers('cookie') header: string,
               @Res({ passthrough: true }) reply: Reply) {
    enforceOrigin(origin);
    const token = tokenFrom(header);
    if (token) await Session.deleteOne({ digest: digest(token) });
    reply.header('Set-Cookie', cookie('', 0));
    return { signedOut: true };
  }

  @Get('audits')
  async audits(@Headers('cookie') header: string) {
    const user = await actor(header, 'audits.manage');
    return Audit.find({ org: user.org }).sort({ createdAt: -1 }).limit(200)
      .select('name location scheduledFor auditor completedAt').lean();
  }

  @Post('audits')
  async scheduleAudit(@Headers('origin') origin: string, @Headers('cookie') header: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const user = await actor(header, 'audits.manage');
    const input = parse(z.strictObject({ name: text, location: text.optional(), scheduledFor: z.iso.date(), auditor: email }), body);
    if (!await User.exists({ org: user.org, email: input.auditor, role: 'admin' })) {
      throw new BadRequestException('Choose an administrator in your organization as auditor');
    }
    const assets = await Asset.find({
      org: user.org, ...(input.location ? { location: input.location } : {}),
      status: mongoose.trusted({ $ne: 'disposed' }),
    }).sort({ tag: 1 }).limit(501).select('tag name serial location assignee').lean();
    if (!assets.length) throw new BadRequestException('No assets match the audit scope');
    if (assets.length > 500) throw new BadRequestException('Narrow the audit location to 500 assets or fewer');
    const rows = assets.map(({ _id, ...asset }) => ({ asset: _id, ...asset }));
    const audit = await Audit.create({ org: user.org, ...input, rows, createdBy: user.email });
    return { _id: audit._id };
  }

  @Get('audits/:id')
  async audit(@Headers('cookie') header: string, @Param('id') id: string) {
    const user = await actor(header, 'audits.manage');
    return auditDetails(user.org, id);
  }

  @Post('audits/:id/finding')
  async auditFinding(@Headers('origin') origin: string, @Headers('cookie') header: string,
                     @Param('id') id: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const user = await actor(header, 'audits.manage');
    const finding = parse(z.strictObject({
      tag: text, result: z.enum(['verified', 'missing', 'mismatch']), condition: text.optional(),
      observedSerial: text.optional(), observedLocation: text.optional(), observedAssignee: email.optional(), note: text.optional(),
    }), body);
    if ((finding.result !== 'verified' && !finding.note) || (finding.result !== 'missing' && !finding.condition)) {
      throw new BadRequestException('Record condition for found assets and a note for discrepancies');
    }
    return changeAudit(user.org, id, user.email, { finding });
  }

  @Post('audits/:id/correction')
  async auditCorrection(@Headers('origin') origin: string, @Headers('cookie') header: string,
                        @Param('id') id: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const user = await actor(header, 'audits.manage');
    const input = parse(z.strictObject({ tag: text, correction: text }), body);
    return changeAudit(user.org, id, user.email, input);
  }

  @Post('audits/:id/complete')
  async completeAudit(@Headers('origin') origin: string, @Headers('cookie') header: string, @Param('id') id: string) {
    enforceOrigin(origin);
    const user = await actor(header, 'audits.manage');
    return changeAudit(user.org, id, user.email, { complete: true });
  }

  @Get('assets')
  async assets(@Headers('cookie') header?: string) {
    const user = await actor(header, 'assets.read');
    return Asset.find({ org: user.org }).sort({ createdAt: -1 }).limit(500)
      .select('-org -__v').lean();
  }

  @Get('dashboard')
  async dashboard(@Headers('cookie') header?: string) {
    const user = await actor(header, 'dashboard.read');
    return Asset.aggregate([
      { $match: { org: user.org } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
  }

  @Post('assets')
  async create(@Headers('origin') origin: string, @Headers('cookie') header: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const user = await actor(header, 'assets.write');
    const input = parse(assetBody, body);
    return mongoose.connection.transaction(async session => {
      const sequence = await Counter.findOneAndUpdate(
        { _id: user.org }, { $inc: { sequence: 1 } }, { upsert: true, returnDocument: 'after', session },
      );
      const tag = 'LA-' + String(sequence!.sequence).padStart(6, '0');
      const [asset] = await Asset.create([{ ...input, tag, org: user.org }], { session });
      await History.create([{ org: user.org, asset: asset._id, status: asset.status, actor: user.email, reason: 'Registered' }], { session });
      return { _id: asset._id, tag };
    });
  }

  @Get('assets/:id/history')
  async history(@Headers('cookie') header: string, @Param('id') id: string) {
    const user = await actor(header, 'assets.read');
    if (!mongoose.isObjectIdOrHexString(id) || !await Asset.exists({ _id: id, org: user.org })) {
      throw new NotFoundException('Asset not found');
    }
    return History.find({ org: user.org, asset: id }).sort({ createdAt: -1 })
      .limit(200).select('-org -__v').lean();
  }

  @Post('assets/:id/transition')
  async transition(@Headers('origin') origin: string, @Headers('cookie') header: string,
                   @Param('id') id: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const user = await actor(header, 'assets.write');
    const input = parse(transitionBody, body);
    if (!mongoose.isObjectIdOrHexString(id)) throw new NotFoundException('Asset not found');
    if ((input.status === 'assigned') !== Boolean(input.assignee)) {
      throw new BadRequestException('An assignee is required only when checking out an asset');
    }
    return mongoose.connection.transaction(async session => {
      const asset = await Asset.findOne({ _id: id, org: user.org }).session(session);
      if (!asset) throw new NotFoundException('Asset not found');
      if (asset.status !== input.expected || !canTransition(asset.status, input.status)) {
        throw new ConflictException('Asset status changed or this transition is unavailable');
      }
      if (input.assignee && !await User.exists({ org: user.org, email: input.assignee }).session(session)) {
        throw new BadRequestException('Assignee must belong to your organization');
      }
      const previous = asset.status;
      const previousAssignee = asset.assignee;
      asset.status = input.status;
      asset.assignee = input.assignee;
      await asset.save({ session });
      await History.create([{
        org: user.org, asset: asset._id, previous, previousAssignee, status: asset.status,
        assignee: asset.assignee, actor: user.email, reason: input.reason,
      }], { session });
      return { _id: asset._id, status: asset.status };
    });
  }
}

@Module({ controllers: [ApiController] })
class ApplicationModule {}

async function main() {
  if (!process.env.MONGODB_URI || !process.env.APP_ORIGIN) throw new Error('MONGODB_URI and APP_ORIGIN are required');
  await mongoose.connect(process.env.MONGODB_URI, { sanitizeFilter: true });
  await Promise.all([User.init(), Session.init(), Asset.init(), History.init(), Counter.init(), Audit.init()]);
  if (process.argv.includes('--create-admin') || process.argv.includes('--create-user')) {
    const input = parse(z.strictObject({ email, password: z.string().min(14).max(256), org: text }), {
      email: process.env.BOOTSTRAP_EMAIL, password: process.env.BOOTSTRAP_PASSWORD, org: process.env.BOOTSTRAP_ORG,
    });
    const role = process.argv.includes('--create-admin') ? 'admin' : parse(z.enum(roles), process.env.BOOTSTRAP_ROLE);
    const salt = randomBytes(16).toString('hex');
    await User.create({ email: input.email, org: input.org, role,
      password: salt + ':' + (await derivePassword(input.password, salt)).toString('hex') });
    await mongoose.disconnect();
    return;
  }
  const app = await NestFactory.create(ApplicationModule, new FastifyAdapter({ bodyLimit: 65536 }));
  app.enableShutdownHooks();
  await app.listen(4000, '0.0.0.0');
}

main().catch(error => {
  console.error('LayaAsset API startup failed:', error instanceof Error ? error.name : 'Unknown error');
  process.exitCode = 1;
  void mongoose.disconnect();
});
