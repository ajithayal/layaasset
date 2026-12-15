import 'reflect-metadata';
import { checkAccess, initializeEnterprise, isManaged } from './tenant.js';
import { sandboxInvitation, startDelivery } from './outbox.js';
import { EnterpriseController } from './enterprise.js';
import { OperationsController } from './operations.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import { ProfileController, initializeProfiles,newQr,assignments } from './profile.js';
import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get,
  Headers, Module, NotFoundException, Param, Post, Query, Res, UnauthorizedException,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter } from '@nestjs/platform-fastify';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import mongoose, { Schema } from 'mongoose';
import { z } from 'zod';
import { canTransition, statuses } from './lifecycle.js';

import { permissionsFor, roles, type Permission } from './access.js';
import { Employee, EquipmentRequest, preparation, equipmentItems, equipmentSelector, processEquipment, laptopCategory } from './equipment.js';
import { Invoice } from './invoices.js';
import { Audit, auditDetails, changeAudit } from './audit.js';

import { getModule, listRegister, ModuleChange, ModuleRecord, writeRegister } from './module-records.js';
import { registers } from './module-registry.js';

const trace=new AsyncLocalStorage<{ip:string;device:string;actorId?:string;role?:string}>();
const org = { type: String, required: true };
export const User = mongoose.model('User', new Schema({
  org, email: { type: String, required: true, unique: true },
  companyId: String, siteId: String, access:String,
  username: { type: String, unique: true, sparse: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: roles, required: true },
}));
export const Session = mongoose.model('Session', new Schema({
  digest: { type: String, unique: true, required: true },
  user: { type: Schema.Types.ObjectId, required: true },
  expires: { type: Date, required: true, expires: 0 },
}));
const assetSchema = new Schema({
  org, tag: { type: String, required: true }, name: { type: String, required: true },
  category: { type: String, required: true }, location: String, company: String, site: String, serial: String,
  status: { type: String, enum: [...statuses,'draft'] as const, required: true, default: 'available' },
  assignee: String,
  assetId: String, serialKey: String, macKeys: { type: [String], default: undefined }, version: { type: Number, default: 0 },
  draft: Boolean, isDeleted: Boolean, createdBy: String, updatedBy: String,
  details: { type: Map, of: String, select: false }, qr: { value: String, generatedAt: Date, printedCount: Number, lastPrintedAt: Date, lastPrintedBy: String },
  reservation: Schema.Types.ObjectId,
  issuedEquipment: [String],
}, { timestamps: true });
assetSchema.index({ org:1, assetId:1 }, { unique:true, partialFilterExpression:{assetId:{$type:'string'}} });
assetSchema.index({ org:1, company:1, serialKey:1 }, {unique:true, partialFilterExpression:{serialKey:{$type:'string'}}});
assetSchema.index({ org:1, company:1, macKeys:1 }, {unique:true, partialFilterExpression:{macKeys:{$type:'array'}}});
assetSchema.index({ org:1, company:1, site:1, status:1 });
assetSchema.index({org:1,category:1});assetSchema.index({org:1,assignee:1});assetSchema.index({org:1,'details.warrantyEnd':1});
assetSchema.index({name:'text',assetId:'text',serial:'text',tag:'text','details.hostname':'text'});
assetSchema.pre(['find','findOne','countDocuments','findOneAndUpdate'], function() {
  if (!Object.hasOwn(this.getFilter(),'isDeleted')) this.where({ isDeleted:mongoose.trusted({$ne:true}),draft:mongoose.trusted({$ne:true}) });
});
assetSchema.pre('aggregate', function() { this.pipeline().unshift({$match:{isDeleted:{$ne:true},draft:{$ne:true}}}); });
assetSchema.index({ org: 1, tag: 1 }, { unique: true });
export const Asset = mongoose.model('Asset', assetSchema);
export const Counter = mongoose.model('Counter', new Schema({ _id: String, sequence: Number }));
const historySchema=new Schema({
  org, asset: { type: Schema.Types.ObjectId, required: true }, previous: String,
  action: String, actorId: String, role:String, company:String, site:String, ip:String, device:String, changes:[{_id:false,field:String,oldValue:String,newValue:String}],
  status: String, previousAssignee: String, assignee: String, reason: String, actor: String,
}, { timestamps: true, collection:'asset_history' });
historySchema.index({ org: 1, asset: 1, createdAt: -1 });
historySchema.pre('validate',async function() {
  const request=trace.getStore(); if(request){this.ip??=request.ip;this.device??=request.device;this.actorId??=request.actorId;this.role??=request.role;}
  if(this.action)return;
  const a=await Asset.findOne({_id:this.asset,org:this.org}).session(this.$session()).select('company site');
  this.company=a?.company;this.site=a?.site;
  this.action=!this.previous?'CREATED':this.status==='assigned'?'ASSIGNED':this.previousAssignee?'RETURNED':this.status==='retired'?'RETIRED':this.status==='disposed'?'DISPOSED':'STATUS_CHANGED';
  this.changes.push({field:'status',oldValue:this.previous||'',newValue:this.status||''});
  if(this.assignee||this.previousAssignee)this.changes.push({field:'holder',oldValue:this.previousAssignee||'',newValue:this.assignee||''});
});
export const History=mongoose.model('AssetHistory',historySchema);

export function derivePassword(password: string, salt: string) {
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
const username = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._-]{2,31}$/);
const loginBody = z.strictObject({ code:z.string().trim().toUpperCase().max(30).optional(), email: z.union([email, username]), password: z.string().min(1).max(256) });
const assetBody = z.strictObject({
  name: text, category: text, company: text.optional(), site: text.optional(), location: text.optional(), serial: text.optional(),
});
const transitionBody = z.strictObject({
  status: z.enum(statuses), expected: z.enum(statuses), reason: text, assignee: email.optional(),
});
function assetScope(company?: string, site?: string) {
  const decode = (value: string) => {
    try { return parse(text, decodeURIComponent(value)); }
    catch { throw new BadRequestException('Invalid workspace context'); }
  };
  return { ...(company && { company: decode(company) }), ...(site && { site: decode(site) }) };
}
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
export async function actor(header?: string, permission?: Permission, scoped = false) {
  const token = tokenFrom(header);
  if (!token) throw new UnauthorizedException();
  const session = await Session.findOne({ digest: digest(token), expires: mongoose.trusted({ $gt: new Date() }) });
  const user = session && await User.findById(session.user);
  if (!user) throw new UnauthorizedException();
  await checkAccess(user,!!permission);
  if (permission && !permissionsFor(user.role).includes(permission)) throw new ForbiddenException();
  if (permission && (user.companyId || user.siteId) && !scoped) throw new ForbiddenException('This operation requires organization-wide access');
  const request=trace.getStore();if(request){request.actorId=String(user._id);request.role=user.role;}
  return user;
}
export function enforceOrigin(origin?: string) {
  if (!origin || origin !== process.env.APP_ORIGIN) throw new ForbiddenException('Origin rejected');
}
function equipmentActor(user: { org: string; email: string; role: string }) {
  return { org: user.org, email: user.email, it: permissionsFor(user.role).includes('equipment.manage') };
}
async function account(user:{org:string;email:string;role:string;access?:string|null}){
  const t=await checkAccess(user);
  return {email:user.email,role:user.role,code:t?.code, organization:t?.name,
    permissions:t ? [...(t.modules.includes('Assets')?permissionsFor(user.role):[]),'enterprise'] : permissionsFor(user.role)};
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
    const identity = input.email.includes('@') ? { email: input.email } : { username: input.email };
    const user = await User.findOne(identity).select('+password');
    const [salt, stored] = (user?.password ?? '0'.repeat(32) + ':' + '0'.repeat(128)).split(':');
    const actual = await derivePassword(input.password, salt);
    if (!timingSafeEqual(actual, Buffer.from(stored, 'hex')) || !user) {
      throw new UnauthorizedException('Invalid username, email, or password');
    }
    const tenant=await checkAccess(user);
    if ((tenant?.code||'')!==(input.code||'')) throw new UnauthorizedException('Check organization code');
    const token = randomBytes(32).toString('hex');
    const age = 8 * 60 * 60;
    await Session.create({ digest: digest(token), user: user._id, expires: new Date(Date.now() + age * 1000) });
    reply.header('Set-Cookie', cookie(token, age));
    return account(user);
  }

  @Get('auth/me')
  async me(@Headers('cookie') header?: string) {
    const user = await actor(header);
    return account(user);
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

  @Get('employees')
  async employees(@Headers('cookie') header: string, @Headers('x-laya-company') company?: string, @Headers('x-laya-site') site?: string) {
    const user = await actor(header, 'equipment.manage');
    return Employee.find({ org: user.org, ...assetScope(company, site) }).sort({ name: 1 }).limit(500).select('-org -revision -__v').lean();
  }

  @Post('employees')
  async addEmployee(@Headers('origin') origin: string, @Headers('cookie') header: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const user = await actor(header, 'equipment.manage');
    const input = parse(z.strictObject({
      employeeId: text, name: text, email, manager: email, phone: text.optional(), company: text.optional(),
      department: text.optional(), designation: text.optional(), site: text.optional(), location: text.optional(),
      joiningDate: z.iso.date().optional(), lastWorkingDate: z.iso.date().optional(),
      status: z.enum(['active', 'inactive', 'resigned', 'terminated']).default('active'),
    }), body);
    const accounts = await User.find({ org: user.org, email: mongoose.trusted({ $in: [input.email, input.manager] }) });
    if (accounts.length !== 2 || accounts.some(account => !permissionsFor(account.role).includes('equipment.request'))) {
      throw new BadRequestException('Employee and manager need distinct accounts with equipment access in this organization');
    }
    try {
      const employee = await Employee.create({ ...input, org: user.org });
      return { _id: employee._id };
    } catch (cause) {
      if (cause instanceof mongoose.mongo.MongoServerError && cause.code === 11000) throw new ConflictException('Employee ID or email already exists');
      throw cause;
    }
  }

  @Get('equipment/requests')
  async equipmentRequests(@Headers('cookie') header: string) {
    const user = await actor(header, 'equipment.request');
    return { requests: await EquipmentRequest.find(equipmentSelector(equipmentActor(user))).sort({ createdAt: -1 })
      .limit(250).select('-org -__v').lean(), preparation, equipmentItems };
  }

  @Post('equipment/requests')
  async equipmentRequest(@Headers('origin') origin: string, @Headers('cookie') header: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const user = await actor(header, 'equipment.request');
    const input = parse(z.strictObject({ kind: z.enum(['issue', 'return', 'replacement']), employee: email.optional(),
      reason: text, items: z.array(z.enum(equipmentItems)).max(10).optional() }), body);
    const identity = input.employee ?? user.email;
    if (identity !== user.email && !equipmentActor(user).it) throw new ForbiddenException();
    const employee = await Employee.findOne({ org: user.org, email: identity });
    if (!employee || (input.kind !== 'return' && employee.status !== 'active')) throw new BadRequestException('An eligible employee record is required');
    const assigned = await Asset.find({ org: user.org, assignee: identity, status: 'assigned', category: laptopCategory }).limit(2);
    if (input.kind === 'issue' ? assigned.length > 0 : assigned.length !== 1) throw new ConflictException('Employee laptop assignment does not match this request');
    const previous = assigned[0];
    const request = await EquipmentRequest.create({
      org: user.org, creator: user.email, employee: identity, manager: employee.manager, kind: input.kind,
      reason: input.reason, requested: [...new Set(input.items)], previousItems: previous?.issuedEquipment ?? [],
      previous: previous?._id, previousTag: previous?.tag,
      events: [{ stage: 'manager', actor: user.email, note: input.reason, at: new Date() }],
    });
    return { _id: request._id };
  }

  @Post('equipment/requests/:id/action')
  async equipmentAction(@Headers('origin') origin: string, @Headers('cookie') header: string,
                        @Param('id') id: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const user = await actor(header, 'equipment.request');
    const input = parse(z.strictObject({
      action: z.enum(['approve', 'reject', 'changes', 'reserve', 'prepare', 'return-check', 'acknowledge', 'cancel']),
      note: text.optional(), tag: text.optional(), oldTag: text.optional(), serial: text.optional(), condition: text.optional(),
      destination: z.enum(['available', 'maintenance', 'retired']).optional(),
      checklist: z.array(z.strictObject({ item: z.enum(preparation), disposition: z.enum(['completed', 'not-applicable']) })).max(18).optional(),
      items: z.array(z.enum(equipmentItems)).max(10).optional(), previousItems: z.array(z.enum(equipmentItems)).max(10).optional(),
      migrationConfirmed: z.boolean().optional(),
    }), body);
    return processEquipment(Asset, History, id, equipmentActor(user), input);
  }

  @Get('invoices')
  async invoices(@Headers('cookie') header: string) {
    const user = await actor(header, 'invoices.manage');
    return Invoice.find({ org: user.org }).sort({ date: -1, createdAt: -1 }).limit(500)
      .populate({ path: 'assetIds', select: 'tag name serial assignee', match: { org: user.org } }).select('-org -__v').lean();
  }

  @Post('invoices')
  async addInvoice(@Headers('origin') origin: string, @Headers('cookie') header: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const user = await actor(header, 'invoices.manage');
    const minor = z.number().int().min(0).max(10000000000);
    const gstin = z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z0-9]{13}$/);
    const input = parse(z.strictObject({
      number: text, date: z.iso.date(), supplier: text, company: text.optional(),
      supplierGstin: gstin.optional(), companyGstin: gstin.optional(), category: text.optional(),
      description: text.optional(), quantity: z.number().int().min(1).max(10000), unitMinor: minor,
      cgstMinor: minor, sgstMinor: minor, igstMinor: minor, currency: z.string().regex(/^[A-Z]{3}$/),
      warranty: text.optional(), remarks: text.optional(), assetTags: z.array(text).max(100),
    }), body);
    if (input.igstMinor > 0 && (input.cgstMinor > 0 || input.sgstMinor > 0)) {
      throw new BadRequestException('Use IGST or CGST and SGST for an invoice');
    }
    const tags = [...new Set(input.assetTags)];
    const assets = await Asset.find({ org: user.org, tag: mongoose.trusted({ $in: tags }) }).select('_id');
    if (assets.length !== tags.length) throw new BadRequestException('One or more asset tags were not found in your organization');
    const taxableMinor = input.quantity * input.unitMinor;
    const taxMinor = input.cgstMinor + input.sgstMinor + input.igstMinor;
    try {
      const invoice = await Invoice.create({ ...input, taxableMinor, taxMinor, totalMinor: taxableMinor + taxMinor,
        org: user.org, assetIds: assets.map(asset => asset._id), createdBy: user.email, updatedBy: user.email });
      return { _id: invoice._id };
    } catch (cause) {
      if (cause instanceof mongoose.mongo.MongoServerError && cause.code === 11000) throw new ConflictException('Invoice already exists for this supplier');
      throw cause;
    }
  }

  @Get('modules/:id')
  async moduleView(@Headers('cookie') header: string, @Param('id') id: string, @Query() query: unknown) {
    const user = await actor(header, 'features.read');
    const view = getModule(id);
    if (view.kind === 'pending') return view;
    if (view.kind === 'register') {
      const { page, archived } = parse(z.strictObject({ page: z.coerce.number().int().min(0).max(10000).default(0),
        archived: z.enum(['0', '1']).default('0') }), query);
      const definition = registers[view.register];
      return { ...view, definition, ...(await listRegister(user.org, view.register, view.filter, archived === '1' ? 'archived' : 'active', page)) };
    }
    return { ...view, ...(await moduleProjection(view.source, user)) };
  }

  @Post('modules/:id')
  async moduleWrite(@Headers('origin') origin: string, @Headers('cookie') header: string, @Param('id') id: string, @Body() body: unknown) {
    enforceOrigin(origin);
    const user = await actor(header, 'features.read');
    const command = parse(z.strictObject({ action: z.enum(['create', 'update', 'archive', 'restore']),
      id: z.string().length(24).optional(), revision: z.number().int().min(0).optional(),
      values: z.record(z.string().max(60), z.string().max(2000)).optional() }), body);
    return writeRegister(id, user, command, async (tags, session) => {
      const count = await Asset.countDocuments({ org: user.org, tag: mongoose.trusted({ $in: tags }) }).session(session);
      if (count !== tags.length) throw new BadRequestException('Choose asset tags from this organization');
    }, async(tag,status,previous,reference,session)=>{
      const asset=await Asset.findOne({org:user.org,tag}).session(session);if(!asset)return;
      await History.create([{org:user.org,asset:asset._id,company:asset.company,site:asset.site,status:asset.status,actor:user.email,action:['Closed','Resolved'].includes(status)?'MAINTENANCE_CLOSED':previous?'MAINTENANCE_UPDATED':'MAINTENANCE_OPENED',reason:reference,changes:[{field:'service status',oldValue:previous,newValue:status}]}],{session});
    });
  }

  @Get('context')
  async context(@Headers('cookie') header: string) {
    const user = await actor(header, 'assets.read', true);
    if(user.companyId || user.siteId) return [{company:user.companyId,site:user.siteId}];
    const [organizations, assets] = await Promise.all([
      ModuleRecord.find({ org: user.org, register: 'organization', archived: false }).select('values').lean(),
      Asset.aggregate([{ $match: { org: user.org } }, { $group: { _id: { company: '$company', site: '$site' } } }]),
    ]);
    const names = new Map(organizations.filter(r => r.values.type === 'Company').map(r => [r.values.reference, r.values.name]));
    return [
      ...Array.from(names.values(), company => ({ company })),
      ...organizations.filter(r => r.values.type === 'Site').map(r => ({ company: names.get(r.values.parent), site: r.values.name })),
      ...assets.map(r => r._id),
    ];
  }

  @Get('reports/snapshot')
  async snapshot(@Headers('cookie') header: string, @Headers('x-laya-company') company?: string, @Headers('x-laya-site') site?: string) {
    const user = await actor(header, 'features.read');
    const assets = await Asset.find({ org: user.org, ...assetScope(company, site) }).select('-org -__v').lean();
    const [licenses, history] = await Promise.all([
      ModuleRecord.find({ org: user.org, register: 'licenses', archived: false }).select('values').lean(),
      History.find({ org: user.org, asset: mongoose.trusted({ $in: assets.map(a => a._id) }) }).select('-org -__v').lean(),
    ]);
    return { assets, licenses: licenses.map(l => l.values), history };
  }

  @Post('reports/import')
  async importReport(@Headers('cookie') header: string, @Headers('origin') origin: string, @Body() body: unknown,
    @Headers('x-laya-company') company?: string, @Headers('x-laya-site') site?: string) {
    enforceOrigin(origin);
    const user = await actor(header, 'features.read');
    const rows = parse(z.array(z.strictObject({ tag: text, name: text, type: text, user: z.union([email,z.literal('')]),
      status: z.enum(statuses) })).min(1).max(1000), body);
    const scope = assetScope(company, site);
    if (rows.some(row => (row.status === 'assigned') !== Boolean(row.user))) throw new BadRequestException('Check assigned users and statuses');
    const accounts = [...new Set(rows.flatMap(row => row.user ? [row.user] : []))];
    try {
      return await mongoose.connection.transaction(async session => {
        if (await User.countDocuments({ org: user.org, email: mongoose.trusted({ $in: accounts }) }).session(session) !== accounts.length)
          throw new BadRequestException('Unknown assignee');
        const assets = await Asset.insertMany(rows.map(r => ({ org: user.org, ...scope, name: r.name, category: r.type,
          tag: r.tag, status: r.status, assignee: r.user || undefined })), { session });
        for(const a of assets){a.assetId=String(a._id);a.createdBy=user.email;a.updatedBy=user.email;newQr(a);await a.save({session});await History.create([{org:a.org,asset:a._id,action:'QR_GENERATED',status:a.status,actor:user.email,reason:'Initial label'}],{session});}
        for (const row of rows) {
          const match = /^LA-(\d+)$/.exec(row.tag);
          if (match) {
            const sequence = Number(match[1]);
            if (!Number.isSafeInteger(sequence) || sequence >= Number.MAX_SAFE_INTEGER) throw new BadRequestException('Invalid generated tag');
            await Counter.updateOne({ _id: user.org }, { $max: { sequence } }, { upsert: true, session });
          }
        }
        await History.insertMany(assets.map(a => ({ org: user.org, asset: a._id, status: a.status, assignee: a.assignee,
          reason: 'Imported from CSV', actor: user.email })), { session });
        return { count: assets.length };
      });
    } catch (cause) {
      if (cause instanceof mongoose.mongo.MongoServerError && cause.code === 11000) throw new ConflictException('Asset tag already exists');
      throw cause;
    }
  }

  @Get('allocation/people')
  async allocationPeople(@Headers('cookie') header: string) {
    const user = await actor(header, 'assets.write');
    return User.distinct('email', { org: user.org });
  }

  @Get('assets')
  async assets(@Headers('cookie') header: string, @Headers('x-laya-company') company?: string, @Headers('x-laya-site') site?: string) {
    const user = await actor(header, 'assets.read', true);
    return Asset.find({ org: user.org, ...assetScope(company, site), ...(user.companyId && {company:user.companyId}), ...(user.siteId && {site:user.siteId}) }).sort({ createdAt: -1 }).limit(500)
      .select('-org -__v').lean();
  }

  @Get('dashboard')
  async dashboard(@Headers('cookie') header: string, @Headers('x-laya-company') company?: string, @Headers('x-laya-site') site?: string) {
    const user = await actor(header, 'dashboard.read', true);
    return Asset.aggregate([
      { $match: { org: user.org, ...assetScope(company, site), ...(user.companyId && {company:user.companyId}), ...(user.siteId && {site:user.siteId}) } },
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
      const asset = new Asset({ ...input,tag,org:user.org,serialKey:input.serial?.toUpperCase(),createdBy:user.email,updatedBy:user.email });
      asset.assetId=String(asset._id);newQr(asset);await asset.save({session});
      await History.create([{org:user.org,asset:asset._id,actor:user.email,company:asset.company,site:asset.site,action:'QR_GENERATED',reason:'Initial label',status:asset.status}],{session});
      await History.create([{ org: user.org, asset: asset._id, status: asset.status, actor: user.email, reason: 'Registered' }], { session });
      return { _id: asset._id, tag };
    });
  }

  @Get('assets/:id/history')
  async history(@Headers('cookie') header: string, @Param('id') id: string) {
    const user = await actor(header, 'assets.read',true);
    if (!mongoose.isObjectIdOrHexString(id) || !await Asset.exists({ _id: id, org: user.org,...(user.companyId&&{company:user.companyId}),...(user.siteId&&{site:user.siteId}) })) {
      throw new NotFoundException('Asset not found');
    }
    return History.find({ org: user.org, asset: id, action:mongoose.trusted({$nin:['QR_GENERATED','QR_REGENERATED','QR_PRINTED','QR_SCANNED']}) }).sort({ createdAt: -1 })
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
      const asset = await Asset.findOne({ _id: id, org: user.org }).select('+details').session(session);
      if (!asset) throw new NotFoundException('Asset not found');
      if (asset.reservation || (laptopCategory.test(asset.category) &&
          (asset.issuedEquipment?.length || await Employee.exists({
            org: user.org, email: mongoose.trusted({ $in: [asset.assignee, input.assignee].filter((value): value is string => typeof value === 'string') }),
          }).session(session)))) {
        throw new ConflictException('Use the equipment request workflow for this laptop');
      }
      if(input.status==='disposed')throw new ConflictException('Use the disposal approval on the asset profile');
      if (asset.status === 'draft' || asset.status !== input.expected || !canTransition(asset.status, input.status)) {
        throw new ConflictException('Asset status changed or this transition is unavailable');
      }
      if (input.assignee && !await User.exists({ org: user.org, email: input.assignee }).session(session)) {
        throw new BadRequestException('Assignee must belong to your organization');
      }
      const previous = asset.status;
      const previousAssignee = asset.assignee;
      asset.version=(asset.version??0)+1;asset.updatedBy=user.email;
      asset.status = input.status;
      asset.assignee = input.assignee;
      if(input.assignee){asset.set('details.holder',input.assignee);asset.set('details.assignTo','Employee');await assignments.create([{org:user.org,asset:asset._id,holder:input.assignee,type:'Employee',from:new Date(),createdBy:user.email,company:asset.company,site:asset.site}],{session});}
      else if(previousAssignee){asset.set('details.holder',undefined);asset.set('details.assignTo',undefined);await assignments.updateOne({asset:asset._id,org:user.org,returned:null},{returned:new Date()},{session});}
      await asset.save({ session });
      await History.create([{
        org: user.org, asset: asset._id, previous, previousAssignee, status: asset.status,
        assignee: asset.assignee, actor: user.email, reason: input.reason,
      }], { session });
      return { _id: asset._id, status: asset.status };
    });
  }
}

@Module({ controllers: [ApiController, ProfileController, EnterpriseController, OperationsController] })
class ApplicationModule {}

const infrastructureTypes: Record<string, RegExp> = {
  servers: /server/i, 'virtual-machines': /virtual machine|hypervisor/i, storage: /storage|nas|san/i,
  firewalls: /firewall/i, switches: /switch/i, routers: /router/i, 'wireless-devices': /wireless|access point/i,
  endpoints: /laptop|desktop|endpoint|workstation/i, 'cloud-resources': /cloud/i,
};
function projection(fields: string[], rows: Record<string, unknown>[]) {
  return { fields, records: rows.map((row, index) => ({
    _id: String(row._id ?? index),
    values: Object.fromEntries(fields.map(key => [key, row[key] == null ? '' : String(row[key])])),
  })) };
}
async function moduleProjection(source: string, user: { org: string; email: string }) {
  const trace=new AsyncLocalStorage<{ip:string;device:string;actorId?:string;role?:string}>();
const org = user.org;
  if (source === 'health') {
    await mongoose.connection.db!.admin().ping();
    return projection(['service', 'status'], [{ service: 'MongoDB', status: 'Connected' }]);
  }
  if (source === 'version') return projection(['component', 'version', 'license'],
    [{ component: 'LayaAsset', version: '1.0.0', license: 'MIT' }]);
  if (source === 'roles') return projection(['role', 'permissions'],
    roles.map(role => ({ role, permissions: permissionsFor(role).join(', ') })));
  if (source === 'users') return projection(['email', 'username', 'role'],
    await User.find({ org }).sort({ email: 1 }).limit(500).select('email username role').lean());
  if (source === 'invoices') return projection(['number', 'supplier', 'date', 'total', 'currency'],
    (await Invoice.find({ org }).sort({ date: -1 }).limit(500).select('number supplier date totalMinor currency').lean())
      .map(row => ({ ...row, total: ((row.totalMinor ?? 0) / 100).toFixed(2) })));
  if (source === 'audits') return projection(['name', 'location', 'scheduledFor', 'auditor', 'completedAt'],
    await Audit.find({ org }).sort({ updatedAt: -1 }).limit(500).select('name location scheduledFor auditor completedAt').lean());
  if (source === 'history') return projection(['assetTag', 'previous', 'status', 'actor', 'reason', 'createdAt'],
    (await History.find({ org }).sort({ createdAt: -1 }).limit(500)
      .populate<{ asset: { tag: string } | null }>({ path: 'asset', model: Asset, match: { org }, select: 'tag' }).lean())
      .map(row => ({ ...row, assetTag: row.asset?.tag })));
  if (source === 'changes') return projection(['register', 'action', 'actor', 'createdAt'],
    await ModuleChange.find({ org }).sort({ createdAt: -1 }).limit(500).select('register action actor createdAt').lean());
  if (['coverage', 'licenses', 'work', 'tickets', 'own-tickets'].includes(source)) {
    const register = source === 'own-tickets' ? 'tickets' : source;
    const filter = source === 'own-tickets' ? { 'values.requester': user.email } : {};
    const rows = await ModuleRecord.find({ org, register, archived: false, ...filter }).sort({ updatedAt: -1 }).limit(500).lean({ flattenMaps: true });
    return projection(registers[register].fields.map(field => field.key),
      rows.map(row => ({ ...Object.fromEntries(Object.entries(row.values)), _id: row._id })));
  }
  if (source !== 'assets' && source !== 'assigned' && source !== 'infrastructure' && !Object.hasOwn(infrastructureTypes, source)) {
    throw new NotFoundException('Data source not found');
  }
  const category = source === 'infrastructure' ? new RegExp(Object.values(infrastructureTypes).map(regex => regex.source).join('|'), 'i') : infrastructureTypes[source];
  return projection(['tag', 'name', 'category', 'location', 'status', 'assignee'],
    await Asset.find({ org, ...(category ? { category } : {}), ...(source === 'assigned' ? { status: 'assigned' as const } : {}) })
      .sort({ tag: 1 }).limit(500).select('tag name category location status assignee').lean());
}

async function main() {
  if (!process.env.MONGODB_URI || !process.env.APP_ORIGIN) throw new Error('MONGODB_URI and APP_ORIGIN are required');
  await mongoose.connect(process.env.MONGODB_URI, { sanitizeFilter: true });
  await Promise.all([User.init(), Session.init(), Asset.init(), History.init(), Counter.init(), Audit.init(), Employee.init(), EquipmentRequest.init(), Invoice.init(), ModuleRecord.init(), ModuleChange.init()]);
  await initializeProfiles();
  await initializeEnterprise();
  if(process.argv.includes('--sandbox-invite')){
    const value=await sandboxInvitation(parse(email,process.env.BOOTSTRAP_EMAIL));
    if(value)process.stdout.write(value);
    await mongoose.disconnect();return;
  }
  const localAdmin = process.argv.includes('--create-local-admin');
  if (localAdmin && !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(process.env.APP_ORIGIN).hostname)) {
    throw new Error('Local administrator provisioning requires a loopback application origin');
  }
  if (localAdmin || process.argv.includes('--create-admin') || process.argv.includes('--create-user')) {
    const input = parse(z.strictObject({ email, username: localAdmin ? username : username.optional(),
      password: z.string().min(localAdmin ? 8 : 14).max(256), org: text }), {
      email: process.env.BOOTSTRAP_EMAIL, username: process.env.BOOTSTRAP_USERNAME, password: process.env.BOOTSTRAP_PASSWORD, org: process.env.BOOTSTRAP_ORG,
    });
    if(isManaged(input.org)) throw Error('Use organization provisioning');
    const role = localAdmin || process.argv.includes('--create-admin') ? 'admin' : parse(z.enum(roles), process.env.BOOTSTRAP_ROLE);
    const salt = randomBytes(16).toString('hex');
    await User.create({ email: input.email, username: input.username, org: input.org, role, companyId:process.env.BOOTSTRAP_COMPANY, siteId:process.env.BOOTSTRAP_SITE,
      password: salt + ':' + (await derivePassword(input.password, salt)).toString('hex') });
    await mongoose.disconnect();
    return;
  }
  const app = await NestFactory.create(ApplicationModule, new FastifyAdapter({ bodyLimit: 8 * 1024 * 1024 }));
  app.getHttpAdapter().getInstance().addHook('onRequest',(req,_res,done)=>trace.run({ip:req.ip,device:(req.headers['user-agent']||'').slice(0,250)},done));
  app.enableShutdownHooks();
  startDelivery();
  await app.listen(4000, '0.0.0.0');
}

main().catch(error => {
  console.error('LayaAsset API startup failed:', error instanceof Error ? error.name : 'Unknown error');
  process.exitCode = 1;
  void mongoose.disconnect();
});
