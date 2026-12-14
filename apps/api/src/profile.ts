import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Req,
  Res,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { createCipheriv, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import mongoose, { Schema, Types, type ClientSession } from 'mongoose';
import QRCode from 'qrcode';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { Asset, Counter, History, User, actor, enforceOrigin } from './main.js';
import { ModuleRecord, writeRegister } from './module-records.js';
import { Employee, laptopCategory } from './equipment.js';
import { statuses } from './lifecycle.js';
import { permissionsFor, type Permission } from './access.js';
import { sections, defaults, fieldSchema, type Field } from './profile-fields.js';

type Request = { headers: Record<string, string | undefined>; ip: string; method: string };
type Reply = { header(name: string, value: string): Reply; send(data: Buffer | string): void };
const categories = mongoose.model(
  'AssetCategory',
  new Schema(
    {
      org: String,
      name: String,
      code: String,
      parent: String,
      fields: [{ type: Schema.Types.Mixed }],
      isDeleted: Boolean,
      createdBy: String,
      updatedBy: String,
    },
    { timestamps: true, collection: 'asset_categories' },
  )
    .index({ org: 1, name: 1 }, { unique: true })
    .index({ org: 1, code: 1 }, { unique: true }),
);
const settings = mongoose.model(
  'AssetLabelSettings',
  new Schema(
    { org: { type: String, unique: true }, format: String, size: String, fields: [String], phone: String },
    { timestamps: true, collection: 'qr_label_templates' },
  ),
);
export const assignments = mongoose.model(
  'AssetAssignment',
  new Schema(
    {
      org: String,
      asset: Schema.Types.ObjectId,
      holder: String,
      type: String,
      from: Date,
      expected: Date,
      returned: Date,
      condition: String,
      createdBy: String,
      company: String,
      site: String,
    },
    { timestamps: true, collection: 'asset_assignments' },
  ),
);
const scans = mongoose.model(
  'AssetScan',
  new Schema(
    {
      org: String,
      asset: Schema.Types.ObjectId,
      user: String,
      company: String,
      site: String,
      device: String,
      latitude: Number,
      longitude: Number,
    },
    { timestamps: true, collection: 'qr_scans' },
  ),
);
const attachments = mongoose.model(
  'AssetDocument',
  new Schema(
    {
      org: String,
      asset: Schema.Types.ObjectId,
      file: Schema.Types.ObjectId,
      name: String,
      mime: String,
      size: Number,
      createdBy: String,
      field: String,
    },
    { timestamps: true },
  ),
);
const clean = z.string().trim().max(180);
const recordBody = z.strictObject({
  name: clean.default(''),
  category: clean.default(''),
  tag: clean.optional(),
  serial: clean.optional(),
  company: clean.default(''),
  site: clean.default(''),
  location: clean.optional(),
  status: z
    .enum(['available', 'reserved', 'assigned', 'in-use', 'maintenance', 'missing', 'retired', 'disposed'])
    .default('available'),
  draft: z.boolean().default(false),
  version: z.number().int().optional(),
  details: z.record(z.string().regex(/^[a-z][A-Za-z0-9_]{0,50}$/), z.string().max(2000)).default({}),
});
type Data = z.infer<typeof recordBody>;

function check<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success)
    throw new BadRequestException(r.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(', '));
  return r.data;
}
async function access(req: Request, permission: Permission = 'assets.read') {
  if (!['HEAD', 'GET'].includes(req.method)) enforceOrigin(req.headers.origin);
  const user = await actor(req.headers.cookie, permission, true);
  function context(key: 'company' | 'site', grant?: string | null) {
    const raw = req.headers['x-laya-' + key];
    let selected = '';
    try {
      selected = raw ? decodeURIComponent(raw) : '';
    } catch {
      throw new BadRequestException('Invalid ' + key);
    }
    if (grant && selected && grant !== selected) throw new ForbiddenException();
    return grant || selected;
  }
  const company = context('company', user.companyId),
    site = context('site', user.siteId);
  return { user, scope: { org: user.org, ...(company && { company }), ...(site && { site }) }, req };
}
type Context = Awaited<ReturnType<typeof access>>;
const active = () => mongoose.trusted({ $ne: true });
async function find(ctx: Context, id: string, session?: ClientSession) {
  const choices: Record<string, unknown>[] = [{ assetId: id }];
  if (/^[a-f0-9]{24}$/i.test(id)) choices.push({ _id: id });
  const a = await Asset.findOne({ ...ctx.scope, isDeleted: active(), $or: choices })
    .select('+details')
    .session(session ?? null);
  if (!a) throw new NotFoundException('Asset not found');
  return a;
}
type Item = Awaited<ReturnType<typeof find>>;
function dataOf(a: Item) {
  return {
    name: a.name,
    category: a.category,
    tag: a.tag,assetId:a.assetId,assignee:a.assignee,isDeleted:!!a.isDeleted,
    serial: a.serial || '',
    company: a.company || '',
    site: a.site || '',
    location: a.location || '',
    status: a.status,
    draft: !!a.draft,
    ...Object.fromEntries(a.details ?? []),
  };
}
const masked = (v: unknown) => (String(v ?? '').startsWith('enc:v1:') ? '••••••' : String(v ?? ''));
async function log(
  ctx: Context,
  a: Item,
  action: string,
  reason: string,
  session: ClientSession,
  before: Record<string, unknown> = {},
  after: Record<string, unknown> = {},
) {
  const changes = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((k) => before[k] !== after[k])
    .map((field) => ({ field, oldValue: masked(before[field]), newValue: masked(after[field]) }));
  await History.create(
    [
      {
        org: a.org,
        asset: a._id,
        status: a.status,
        actor: ctx.user.email,
        actorId: String(ctx.user._id),
        role: ctx.user.role,
        company: a.company,
        site: a.site,
        ip: ctx.req.ip,
        device: ctx.req.headers['user-agent']?.slice(0, 250),
        action,
        reason,
        changes,
      },
    ],
    { session },
  );
}
const visible = (a: Item) => ({
  ...a.toObject({ flattenMaps: true }),
  details: Object.fromEntries(Array.from(a.details ?? [], ([k, v]) => [k, masked(v)])),
});
const defaultFormat = '{COMPANY}-{CATEGORY}-{YYYY}-{SEQ}';

const formats = ['50×25', '38×25', '100×50', 'A4'];
async function config(org: string) {
  const s = await settings.findOne({ org }).lean();
  return {
    format: s?.format ?? defaultFormat,
    size: s?.size ?? formats[0],
    fields: s?.fields ?? ['assetId', 'name'],
    phone: s?.phone ?? '',
  };
}
function assertArea(ctx: Context, v: { company?: string; site?: string }) {
  if ((ctx.scope.company && ctx.scope.company !== v.company) || (ctx.scope.site && ctx.scope.site !== v.site))
    throw new ForbiddenException('Outside the selected company or site');
}
function encrypt(value: string) {
  const key = Buffer.from(process.env.ASSET_ENCRYPTION_KEY ?? '', 'base64');
  if (key.length !== 32)
    throw new BadRequestException('Configure the asset encryption key to save a license key');
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key, iv);
  const bytes = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return 'enc:v1:' + Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString('base64');
}
async function seed(org: string) {
  await categories.bulkWrite(
    defaults.map(([name, code, fields]) => ({
      updateOne: {
        filter: { org, name },
        update: { $setOnInsert: { org, name, code, fields, isDeleted: false } },
        upsert: true,
      },
    })),
    { ordered: false },
  );
}
function duplicates(e: unknown): never {
  if (e instanceof mongoose.mongo.MongoServerError && e.code === 11000)
    throw new ConflictException(
      'Duplicate ' +
        Object.keys(e.keyPattern ?? {})
          .filter((k) => !['org', 'company'].includes(k))
          .join(', '),
    );
  throw e;
}
export function newQr(a: Item) {
  a.qr = {
    value: new URL(
      '/a/' + encodeURIComponent(a.assetId || String(a._id)) + '?v=' + randomBytes(16).toString('hex'),
      process.env.APP_ORIGIN,
    ).href,
    generatedAt: new Date(),
    printedCount: a.qr?.printedCount ?? 0,
    lastPrintedAt: a.qr?.lastPrintedAt,
    lastPrintedBy: a.qr?.lastPrintedBy,
  };
}
async function persist(ctx: Context, d: Data, session: ClientSession, id?: string) {
  const existing = id ? await find(ctx, id, session) : undefined;
  if (existing && existing.version !== d.version)
    throw new ConflictException('This asset changed. Reload it before saving.');
  if (existing && !existing.draft && d.draft)
    throw new ConflictException('A registered asset cannot become a draft');
  d.company ||= ctx.scope.company || '';
  d.site ||= ctx.scope.site || '';
  assertArea(ctx, d);
  if (!d.draft && (!d.name || !d.category || !d.company || !d.site))
    throw new BadRequestException('Asset name, category, company and site are required');
  const cat = await categories
    .findOne({ org: ctx.user.org, name: d.category, isDeleted: active() })
    .session(session);
  if (!d.draft && !cat && existing?.category !== d.category)
    throw new BadRequestException('Choose a valid category');
  const definitions = [...Object.values(sections).flat(), ...((cat?.fields ?? []) as Field[])];
  if (
    Object.keys(d.details).some((k) => k !== 'disposalRequestedBy' && !definitions.some((f) => f.key === k))
  )
    throw new BadRequestException('Unknown field for the selected category');
  const details: Record<string, string> = {};
  const disposalRequester = existing?.details?.get('disposalRequestedBy');
  if (disposalRequester) details.disposalRequestedBy = disposalRequester;
  for (const f of definitions) {
    const v = d.details[f.key]?.trim() || '';
    if (!v) {
      if (f.required && !d.draft) throw new BadRequestException(f.label + ' is required');
      continue;
    }
    if (
      (f.type === 'number' && (!Number.isFinite(Number(v)) || Number(v) < 0)) ||
      (f.type === 'date' && !z.iso.date().safeParse(v).success) ||
      (f.type === 'dropdown' && !f.options?.includes(v)) ||
      (f.type === 'checkbox' && !['true', 'false'].includes(v))
    )
      throw new BadRequestException('Invalid ' + f.label);
    if (
      f.type === 'file' &&
      (!existing ||
        !Types.ObjectId.isValid(v) ||
        !(await attachments
          .exists({ _id: v, org: ctx.user.org, asset: existing._id, field: f.key })
          .session(session)))
    )
      throw new BadRequestException('Upload ' + f.label + ' for this asset');
    if (f.type === 'secret') {
      const stored = existing?.details?.get(f.key);
      if (v === '••••••' && !stored) throw new BadRequestException('Enter a new license key');
      details[f.key] = v === '••••••' ? stored! : encrypt(v);
    } else details[f.key] = v;
  }
  for (const [start, end] of [
    ['warrantyStart', 'warrantyEnd'],
    ['amcStart', 'amcEnd'],
    ['assignedDate', 'expectedReturn'],
  ])
    if (details[start] && details[end] && details[end] < details[start])
      throw new BadRequestException(end + ' must follow ' + start);
  for(const key of ['gateway','managementIP'])if(details[key]&&!isIP(details[key]))throw new BadRequestException('Invalid '+key);
  if(details.salvageValue && details.purchaseCost && Number(details.salvageValue)>Number(details.purchaseCost))throw new BadRequestException('Salvage value cannot exceed purchase cost');
  if (details.ipAddress && !isIP(details.ipAddress)) throw new BadRequestException('Invalid IP address');
  if (details.imei && !/^\d{15}$/.test(details.imei))
    throw new BadRequestException('IMEI requires 15 digits');
  for (const [key, register] of [
    ['vendor', 'suppliers'],
    ['amcVendor', 'suppliers'],
    ['software', 'software'],
    ['license', 'licenses'],
  ]) {
    const ref = details[key];
    if (
      ref &&
      (!Types.ObjectId.isValid(ref) ||
        !(await ModuleRecord.exists({ _id: ref, org: ctx.user.org, register, archived: false }).session(
          session,
        )))
    )
      throw new BadRequestException('Choose a valid ' + key);
  }
  const macs = (details.macAddresses ?? '')
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((v) => v.replace(/[:-]/g, '').toUpperCase());
  if (macs.some((m) => !/^([0-9A-F]{12})$/.test(m)) || new Set(macs).size !== macs.length)
    throw new BadRequestException('Invalid or repeated MAC address');
  const before = existing ? dataOf(existing) : {};
  const asset = existing ?? new Asset({ org: ctx.user.org, createdBy: ctx.user.email });
  if (
    existing &&
    !existing.draft &&
    (existing.status !== d.status ||
      (existing.company || '') !== d.company ||
      (existing.site || '') !== d.site ||
      (existing.details?.get('holder') ?? '') !== (details.holder ?? ''))
  )
    throw new BadRequestException('Use a lifecycle action to change status, assignment or site');
  if (!existing || existing.draft) {
    if (d.status === 'disposed') throw new BadRequestException('Disposal requires approval');
    if (!d.draft && ['assigned', 'in-use'].includes(d.status) !== Boolean(details.holder))
      throw new BadRequestException('Assigned or in-use assets require a holder');
    if (details.holder && !details.assignTo) throw new BadRequestException('Choose assignment type');
    if (
      details.assignTo === 'Employee' &&
      details.holder &&
      !(await User.exists({ org: ctx.user.org, email: details.holder }).session(session))
    )
      throw new BadRequestException('Employee account not found');
    if (!d.draft && details.assignTo === 'Employee' && details.holder && laptopCategory.test(d.category) && await Employee.exists({org:ctx.user.org,email:details.holder}).session(session)) throw new ConflictException('Use the laptop issue workflow');
    asset.assignee = details.holder;
  }
  const firstFinal = !d.draft && (!existing || existing.draft);
  if (!asset.assetId && !d.draft) {
    const seq = await Counter.findOneAndUpdate(
      { _id: 'profile:' + ctx.user.org },
      { $inc: { sequence: 1 } },
      { upsert: true, returnDocument: 'after', session },
    );
    const tokens: Record<string, string> = {
      COMPANY:
        d.company
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 12) || 'ORG',
      CATEGORY: cat?.code || 'ASSET',
      YYYY: String(new Date().getUTCFullYear()),
      SEQ: String(seq!.sequence).padStart(6, '0'),
    };
    asset.assetId = (await config(ctx.user.org)).format.replace(/\{(\w+)\}/g, (_, k: string) => tokens[k]);
  }
  const tag =
    (firstFinal && d.tag === asset.tag && asset.tag?.startsWith('DRAFT-') ? '' : d.tag?.trim()) ||
    (firstFinal && asset.tag?.startsWith('DRAFT-') ? asset.assetId : asset.tag) ||
    asset.assetId ||
    'DRAFT-' + asset._id;
  Object.assign(asset, {
    name: d.name || 'Untitled draft',
    category: d.category || 'Uncategorized',
    tag,
    serial: d.serial || undefined,
    serialKey: d.serial?.trim().toUpperCase() || undefined,
    macKeys: macs.length ? macs : undefined,
    company: d.company,
    site: d.site,
    location: d.location,
    status: d.draft?'draft':d.status,
    draft: d.draft,
    details,
    updatedBy: ctx.user.email,
    version: (asset.version ?? 0) + 1,
  });
  if (firstFinal) newQr(asset);
  await asset.save({ session });
  await log(
    ctx,
    asset,
    existing ? 'UPDATED' : 'CREATED',
    d.draft ? 'Draft saved' : 'Asset saved',
    session,
    before,
    dataOf(asset),
  );
  if (firstFinal) {
    await log(ctx, asset, 'QR_GENERATED', 'Initial label', session);
    if (asset.assignee) {
      await assignments.create(
        [
          {
            org: asset.org,
            asset: asset._id,
            holder: asset.assignee,
            type: details.assignTo,
            from: details.assignedDate || new Date(),
            expected: details.expectedReturn || undefined,
            company: asset.company,
            site: asset.site,
            createdBy: ctx.user.email,
          },
        ],
        { session },
      );
      await log(ctx, asset, 'ASSIGNED', 'Assigned at registration', session, {}, { holder: asset.assignee });
    }
  }
  return { id: asset.assetId || String(asset._id), _id: asset._id, version: asset.version };
}
export async function initializeProfiles() {
  await Promise.all([
    categories.init(),
    settings.init(),
    assignments.init(),
    scans.init(),
    attachments.init(),
  ]);
  const db = mongoose.connection.db!;
  await db.collection('assets').updateMany({draft:true,status:{$ne:'draft'}},{$set:{status:'draft'}});
  for await (const legacy of Asset.find({
    assetId: mongoose.trusted({ $exists: false }),
    isDeleted: active(),
    draft: active(),
  }).cursor()) {
    await mongoose.connection.transaction(async (session) => {
      const a = await Asset.findOne({
        _id: legacy._id,
        assetId: mongoose.trusted({ $exists: false }),
      }).session(session);
      if (!a) return;
      a.assetId = String(a._id);
      a.serialKey = a.serial?.trim().toUpperCase() || undefined;
      newQr(a);
      await a.save({ session });
      await History.create(
        [
          {
            org: a.org,
            asset: a._id,
            actor: 'system',
            role: 'system',
            company: a.company,
            site: a.site,
            reason: 'Existing asset label initialized',
            action: 'QR_GENERATED',
            status: a.status,
          },
        ],
        { session },
      );
    });
  }
  if (await db.listCollections({ name: 'assethistories' }).hasNext())
    await db
      .collection('assethistories')
      .aggregate([
        {
          $merge: { into: 'asset_history', on: '_id', whenMatched: 'keepExisting', whenNotMatched: 'insert' },
        },
      ])
      .toArray();
}
@Controller(['api/v1/profile', 'api'])
export class ProfileController {
  @Get('asset-categories')
  async definitions(@Req() req: Request) {
    const ctx = await access(req);
    await seed(ctx.user.org);
    const links = await ModuleRecord.find({
      org: ctx.user.org,
      register: mongoose.trusted({ $in: ['suppliers', 'software', 'licenses'] }),
      archived: false,
    })
      .select('register values')
      .lean();
    return {
      categories: await categories.find({ org: ctx.user.org, isDeleted: active() }).sort({ name: 1 }).lean(),
      sections,
      settings: await config(ctx.user.org),
      links: links.map((l) => ({
        id: l._id,
        register: l.register,
        label: l.values.name || l.values.product || l.values.reference,
      })),
    };
  }
  @Post('asset-categories')
  async category(@Req() req: Request, @Body() raw: unknown) {
    const ctx = await access(req, 'features.read');
    if (ctx.user.companyId || ctx.user.siteId) throw new ForbiddenException();
    const d = check(
      z.strictObject({
        id: z
          .string()
          .regex(/^[a-f0-9]{24}$/)
          .optional(),
        name: clean.min(1),
        code: z.string().regex(/^[A-Z0-9]{1,12}$/),
        parent: clean.optional(),
        fields: z.array(fieldSchema).max(80),
        archive: z.boolean().optional(),
      }),
      raw,
    );
    const keys = new Set(
      Object.values(sections)
        .flat()
        .map((f) => f.key),
    );
    for (const f of d.fields) {
      if (keys.has(f.key) || (f.type === 'dropdown' && !f.options?.length))
        throw new BadRequestException('Duplicate field or missing options: ' + f.key);
      keys.add(f.key);
    }
    try {
      if (d.id) {
        const found = await categories.findOneAndUpdate(
          { _id: d.id, org: ctx.user.org },
          {
            fields: d.fields,
            code: d.code,
            parent: d.parent,
            isDeleted: !!d.archive,
            updatedBy: ctx.user.email,
          },
          { returnDocument: 'after' },
        );
        if (!found) throw new NotFoundException();
        return found;
      }
      return await categories.create({ ...d, org: ctx.user.org, createdBy: ctx.user.email });
    } catch (e) {
      duplicates(e);
    }
  }
  @Post('settings')
  async configure(@Req() req: Request, @Body() body: unknown) {
    const ctx = await access(req, 'features.read');
    if (ctx.user.companyId || ctx.user.siteId) throw new ForbiddenException();
    const s = check(
      z.strictObject({
        format: z
          .string()
          .max(80)
          .regex(/^(?:[A-Z0-9-]|\{(?:COMPANY|CATEGORY|YYYY|SEQ)\})+$/)
          .refine((v) => v.includes('{SEQ}')),
        size: z.enum(['50×25', '38×25', '100×50', 'A4']),
        fields: z.array(z.enum(['logo', 'assetId', 'name', 'serial', 'category', 'site', 'phone'])),
        phone: clean,
      }),
      body,
    );
    return settings.findOneAndUpdate({ org: ctx.user.org }, s, { upsert: true, returnDocument: 'after' });
  }
  @Get('assets')
  async list(@Req() req: Request, @Query() raw: unknown) {
    const ctx = await access(req);
    const q = check(
      z.strictObject({
        q: clean.optional(),
        category: clean.optional(),
        status: z.enum(statuses).optional(),
        page: z.coerce.number().int().min(0).default(0),
        sort: z.enum(['name', 'tag', 'updatedAt']).default('updatedAt'),
        draft: z.enum(['1', '0']).default('0'),
      }),
      raw,
    );
    const regex = new RegExp((q.q || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const filter = {
      ...ctx.scope,
      isDeleted: active(),
      draft: q.draft === '1' ? true : active(),
      ...(q.category && { category: q.category }),
      ...(q.status && { status: q.status }),
      ...(q.q && {
        $or: ['name', 'tag', 'assetId', 'serial', 'assignee', 'details.hostname'].map((k) => ({
          [k]: regex,
        })),
      }),
    };
    return {
      rows: await Asset.find(filter)
        .sort({ [q.sort]: q.sort === 'updatedAt' ? -1 : 1, _id: 1 })
        .skip(q.page * 50)
        .limit(50)
        .lean(),
      total: await Asset.countDocuments(filter),
    };
  }
  @Post('assets/check')
  async checkDuplicates(@Req() req: Request, @Body() raw: unknown) {
    const ctx = await access(req, 'assets.write');
    const d = check(
      z.strictObject({ id: clean.optional(), company: clean, serial: clean, tag: clean, mac: clean }),
      raw,
    );
    const exclude =
      d.id && /^[a-f0-9]{24}$/.test(d.id) ? { _id: mongoose.trusted({ $ne: new Types.ObjectId(d.id) }) } : {};
    const base = { ...ctx.scope, ...exclude, isDeleted: active() };
    assertArea(ctx, { company: d.company, site: ctx.scope.site });
    const [tag, serial, mac] = await Promise.all([
      d.tag && Asset.exists({ ...base, tag: d.tag }),
      d.serial &&
        Asset.exists({
          ...base,
          company: d.company,
          $or: [{ serialKey: d.serial.toUpperCase() }, { serial: d.serial }],
        }),
      d.mac &&
        Asset.exists({
          ...base,
          company: d.company,
          macKeys: mongoose.trusted({
            $in: d.mac.split(/[\s,;]+/).map((m) => m.replace(/[:-]/g, '').toUpperCase()),
          }),
        }),
    ]);
    return { tag: !!tag, serial: !!serial, mac: !!mac };
  }
  @Post('assets')
  async create(@Req() req: Request, @Body() raw: unknown) {
    const ctx = await access(req, 'assets.write');
    await seed(ctx.user.org);
    try {
      return await mongoose.connection.transaction((s) => persist(ctx, check(recordBody, raw), s));
    } catch (e) {
      duplicates(e);
    }
  }
  @Patch('assets/:id')
  async edit(@Req() req: Request, @Param('id') id: string, @Body() raw: unknown) {
    const ctx = await access(req, 'assets.write');
    try {
      return await mongoose.connection.transaction((s) => persist(ctx, check(recordBody, raw), s, id));
    } catch (e) {
      duplicates(e);
    }
  }
  @Get('assets/:id')
  async profile(@Req() req: Request, @Param('id') id: string) {
    const ctx = await access(req);
    const a = await find(ctx, id);
    const cond = { org: ctx.user.org, asset: a._id };
    const [history, docs, service, holders] = await Promise.all([
      History.find(cond).sort({ createdAt: -1, _id: -1 }).limit(200).lean(),
      attachments.find(cond).select('-file').lean(),
      ModuleRecord.find({
        org: a.org,
        register: mongoose.trusted({ $in: ['work', 'tickets'] }),
        'values.assetTag': a.tag,
        archived: false,
      }).lean(),
      assignments.find(cond).sort({ from: -1 }).lean(),
    ]);
    return { asset: visible(a), history, documents: docs, service, assignments: holders };
  }

  @Post('assets/:id/edit')
  async saveEdit(@Req() req: Request, @Param('id') id: string, @Body() raw: unknown) {
    return this.edit(req, id, raw);
  }
  @Delete('assets/:id')
  async remove(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    return this.lifecycle(req, id, 'delete', body);
  }
  @Get('assets/:id/history')
  async timeline(@Req() req: Request, @Param('id') id: string, @Query() query: unknown) {
    const ctx = await access(req);
    const a = await find(ctx, id);
    const q = check(
      z.strictObject({
        action: clean.optional(),
        from: z.iso.date().optional(),
        to: z.iso.date().optional(),
        q: clean.optional(),
        page: z.coerce.number().int().min(0).default(0),
      }),
      query,
    );
    const end = q.to ? new Date(new Date(q.to).getTime() + 86400000) : undefined;
    const range = { ...(q.from && { $gte: new Date(q.from) }), ...(end && { $lt: end }) };
    const re = new RegExp((q.q || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const filter = {
      org: a.org,
      asset: a._id,
      ...(q.action && { action: mongoose.trusted({ $in: q.action.split(',') }) }),
      ...(Object.keys(range).length && { createdAt: mongoose.trusted(range) }),
      ...(q.q && { $or: [{ actor: re }, { reason: re }, { action: re }, { 'changes.field': re }] }),
    };
    return {
      records: await History.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(q.page * 50)
        .limit(50)
        .lean(),
      total: await History.countDocuments(filter),
    };
  }
  @Post('assets/:id/qr')
  async generate(@Req() req: Request, @Param('id') id: string) {
    const ctx = await access(req, 'assets.write');
    return mongoose.connection.transaction(async (s) => {
      const a = await find(ctx, id, s);
      if (a.draft) throw new ConflictException('Publish the draft first');
      const action = a.qr?.value ? 'QR_REGENERATED' : 'QR_GENERATED';
      newQr(a);
      await a.save({ session: s });
      await log(ctx, a, action, 'Label generated', s);
      return a.qr;
    });
  }
  @Get('assets/:id/qr.svg')
  async svg(@Req() req: Request, @Param('id') id: string, @Res() res: Reply) {
    const a = await find(await access(req), id);
    if (!a.qr?.value) throw new NotFoundException();
    res
      .header('Cache-Control', 'no-store')
      .header('Content-Type', 'image/svg+xml')
      .send(await QRCode.toString(a.qr.value, { type: 'svg', margin: 4 }));
  }
  @Post('assets/:id/qr-download')
  async downloadQr(@Req() req: Request, @Param('id') id: string) {
    const ctx = await access(req);
    return mongoose.connection.transaction(async (s) => {
      const a = await find(ctx, id, s);
      if (!a.qr?.value) throw new NotFoundException();
      await log(ctx, a, 'QR_DOWNLOADED', 'QR image downloaded', s);
      return { data: await QRCode.toDataURL(a.qr.value, { width: 480 }) };
    });
  }
  @Get('assets/:id/qr.png')
  async png(@Req() req: Request, @Param('id') id: string, @Res() res: Reply) {
    const a = await find(await access(req), id);
    if (!a.qr?.value) throw new NotFoundException();
    res
      .header('Cache-Control', 'no-store')
      .header('Content-Type', 'image/png')
      .send(await QRCode.toBuffer(a.qr.value, { width: 480 }));
  }
  @Post('assets/scan')
  async scan(@Req() req: Request, @Body() raw: unknown) {
    const ctx = await access(req);
    const d = check(
      z.strictObject({
        url: z.url().max(2048),
        latitude: z.number().min(-90).max(90).optional(),
        longitude: z.number().min(-180).max(180).optional(),
      }),
      raw,
    );
    const u = new URL(d.url);
    if (u.origin !== new URL(process.env.APP_ORIGIN!).origin || !/^\/a\/[^/]+$/.test(u.pathname))
      throw new BadRequestException('Unknown LayaAsset QR code');
    return mongoose.connection.transaction(async (s) => {
      const a = await find(ctx, decodeURIComponent(u.pathname.slice(3)), s);
      if (a.qr?.value !== u.href) throw new ConflictException('This QR code has been replaced');
      await scans.create(
        [
          {
            org: a.org,
            asset: a._id,
            user: ctx.user.email,
            company: a.company,
            site: a.site,
            device: req.headers['user-agent'],
            latitude: d.latitude,
            longitude: d.longitude,
          },
        ],
        { session: s },
      );
      await log(ctx, a, 'QR_SCANNED', 'QR scan', s);
      return { id: a.assetId || String(a._id) };
    });
  }
  @Post('assets/labels/print')
  async labels(@Req() req: Request, @Body() raw: unknown, @Res() res: Reply) {
    const ctx = await access(req);
    const d = check(
      z.strictObject({
        ids: z.array(clean.min(1)).min(1).max(100),
        size: z.enum(['50×25', '38×25', '100×50', 'A4']),
        fields: z.array(z.enum(['logo', 'assetId', 'name', 'serial', 'category', 'site', 'phone'])),
        record: z.boolean().default(true),
      }),
      raw,
    );
    const opts = await config(ctx.user.org);
    const bytes = await mongoose.connection.transaction(async (s) => {
      const items: Item[] = [];
      for (const id of new Set(d.ids)) {
        const a = await find(ctx, id, s);
        if (!a.qr?.value) throw new ConflictException('Generate a QR first for ' + a.tag);
        items.push(a);
      }
      const result = await labelPdf(items, d.size, d.fields, opts.phone);
      if (d.record)
        for (const a of items) {
          a.qr!.printedCount = (a.qr!.printedCount || 0) + 1;
          a.qr!.lastPrintedAt = new Date();
          a.qr!.lastPrintedBy = ctx.user.email;
          await a.save({ session: s });
          await log(ctx, a, 'QR_PRINTED', 'Label issued for printing', s,{printedCount:(a.qr!.printedCount||1)-1},{printedCount:a.qr!.printedCount});
        }
      return result;
    });
    res.header('Content-Type', 'application/pdf').header('Cache-Control', 'no-store').send(bytes);
  }
  @Post('assets/:id/attachments')
  async upload(@Req() req: Request, @Param('id') id: string, @Body() raw: unknown) {
    const ctx = await access(req, 'assets.write');
    const a = await find(ctx, id);
    const d = check(
      z.strictObject({
        name: clean.min(1),
        data: z
          .string()
          .max(7_000_000)
          .regex(/^[a-zA-Z0-9+/]+=*$/),
        field: clean.optional(),
      }),
      raw,
    );
    const b = Buffer.from(d.data, 'base64');
    if (!b.length || b.length > 5 * 1024 * 1024) throw new BadRequestException('Files must be at most 5 MB');
    const mime =
      b.subarray(0, 5).toString() === '%PDF-'
        ? 'application/pdf'
        : b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
          ? 'image/png'
          : b[0] === 255 && b[1] === 216
            ? 'image/jpeg'
            : '';
    if (!mime) throw new BadRequestException('Choose a PDF, PNG or JPEG file');
    const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db!);
    const stream = bucket.openUploadStream(d.name);
    await new Promise<void>((resolve, reject) => {
      stream.once('finish', resolve);
      stream.once('error', reject);
      stream.end(b);
    });
    try {
      return await mongoose.connection.transaction(async (s) => {
        await find(ctx, id, s);
        const [doc] = await attachments.create(
          [
            {
              org: a.org,
              asset: a._id,
              file: stream.id,
              name: d.name,
              mime,
              size: b.length,
              createdBy: ctx.user.email,
              field: d.field,
            },
          ],
          { session: s },
        );
        await log(ctx, a, 'DOCUMENT_ADDED', d.name, s);
        return { id: String(doc._id), name: d.name };
      });
    } catch (e) {
      await bucket.delete(stream.id);
      throw e;
    }
  }
  @Get('assets/:id/attachments/:doc')
  async file(@Req() req: Request, @Param('id') id: string, @Param('doc') doc: string, @Res() res: Reply) {
    const ctx = await access(req);
    const a = await find(ctx, id);
    const d =
      Types.ObjectId.isValid(doc) && (await attachments.findOne({ _id: doc, asset: a._id, org: a.org }));
    if (!d || !d.file) throw new NotFoundException();
    const stream = new mongoose.mongo.GridFSBucket(mongoose.connection.db!).openDownloadStream(d.file);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk);
    res
      .header('Content-Type', d.mime!)
      .header('Content-Disposition', "inline; filename*=UTF-8''" + encodeURIComponent(d.name!))
      .header('Content-Security-Policy', "sandbox; default-src 'none'")
      .header('Cache-Control', 'no-store')
      .send(Buffer.concat(chunks));
  }
  @Post('assets/:id/:action')
  async lifecycle(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('action') action: string,
    @Body() raw: unknown,
  ) {
    const ctx = await access(req, 'assets.write');
    const d = check(
      z.strictObject({
        version: z.number().int(),
        replacement: clean.optional(),
        remarks: clean.min(1),
        holder: clean.optional(),
        type: z.enum(['Employee', 'Department', 'Location']).optional(),
        condition: clean.optional(),
        company: clean.optional(),
        site: clean.optional(),
        location: clean.optional(),
        status: z.enum(['available', 'maintenance', 'retired', 'reserved', 'missing']).optional(),
        expected: z.iso.date().optional(),
      }),
      raw,
    );
    return mongoose.connection.transaction(async (s) => {
      const a = await find(ctx, id, s);
      if ((a.version ?? 0) !== d.version) throw new ConflictException('Reload the asset before changing it');
      const before = dataOf(a);
      let event = '';
      if (a.draft && action !== 'delete') throw new ConflictException('Publish this draft first');
      if (a.reservation || a.issuedEquipment?.length)
        throw new ConflictException('Use the equipment workflow for a reserved or issued kit');
      const details = a.details ?? new Map<string, string>();
      const pending = details.get('disposalRequestedBy');
      if (action === 'replace') {
        if (!a.assignee || !d.replacement || laptopCategory.test(a.category))
          throw new ConflictException(
            'Choose an assigned asset and an available replacement. Use the laptop workflow for laptops.',
          );
        const next = await find(ctx, d.replacement, s);
        if (
          next.status !== 'available' ||
          next.reservation ||
          next.draft ||
          next._id.equals(a._id) ||
          next.category !== a.category ||
          next.company !== a.company ||
          next.site !== a.site
        )
          throw new ConflictException('Choose an available replacement of the same category at this site');
        const oldNext = dataOf(next),
          holder = a.assignee;
        next.status = 'assigned';
        next.assignee = holder;
        next.set('details.holder', holder);
        next.set('details.assignTo', details.get('assignTo') || 'Employee');
        next.version = (next.version || 0) + 1;
        next.updatedBy = ctx.user.email;
        await next.save({ session: s });
        await assignments.updateOne(
          { org: a.org, asset: a._id, returned: null },
          { $set: { returned: new Date(), condition: d.condition } },
          { session: s },
        );
        await assignments.create(
          [
            {
              org: a.org,
              asset: next._id,
              holder,
              type: details.get('assignTo') || 'Employee',
              from: new Date(),
              company: a.company,
              site: a.site,
              createdBy: ctx.user.email,
            },
          ],
          { session: s },
        );
        a.status = 'available';
        a.assignee = undefined;
        for (const k of ['holder', 'assignTo', 'expectedReturn', 'assignedDate']) details.delete(k);
        await log(ctx, next, 'REPLACED', d.remarks + ' · replaces ' + a.tag, s, oldNext, dataOf(next));
        event = 'REPLACED';
      } else if (action === 'assign') {
        if (a.status !== 'available' || !d.holder || !d.type)
          throw new ConflictException('An available asset, holder and assignment type are required');
        if (d.type === 'Employee' && !(await User.exists({ org: a.org, email: d.holder }).session(s)))
          throw new BadRequestException('Employee account not found');
        if (
          d.type === 'Employee' &&
          laptopCategory.test(a.category) &&
          (await Employee.exists({ org: a.org, email: d.holder }).session(s))
        )
          throw new ConflictException('Use the laptop issue workflow');
        a.assignee = d.holder;
        a.status = 'assigned';
        details.set('assignTo', d.type);
        details.set('holder', d.holder);
        details.set('assignedDate', new Date().toISOString().slice(0, 10));
        if (d.expected) details.set('expectedReturn', d.expected);
        await assignments.create(
          [
            {
              org: a.org,
              asset: a._id,
              holder: d.holder,
              type: d.type,
              from: new Date(),
              expected: d.expected,
              createdBy: ctx.user.email,
              company: a.company,
              site: a.site,
            },
          ],
          { session: s },
        );
        event = 'ASSIGNED';
      } else if (action === 'return') {
        if (!a.assignee) throw new ConflictException('Asset has no holder');
        await assignments.updateOne(
          { org: a.org, asset: a._id, returned: null },
          { $set: { returned: new Date(), condition: d.condition } },
          { session: s },
        );
        a.assignee = undefined;
        a.status = 'available';
        for (const k of ['holder', 'assignTo', 'expectedReturn', 'assignedDate']) details.delete(k);
        if (d.condition) details.set('condition', d.condition);
        event = 'RETURNED';
      } else if (action === 'transfer') {
        if (!d.company || !d.site) throw new BadRequestException('Choose a company and site');
        assertArea(
          {
            ...ctx,
            scope: {
              org: a.org,
              company: ctx.user.companyId || undefined,
              site: ctx.user.siteId || undefined,
            },
          },
          d,
        );
        a.company = d.company;
        a.site = d.site;
        a.location = d.location;
        event = 'TRANSFERRED';
      } else if (action === 'status') {
        if (!d.status || a.assignee || ['disposed', 'retired'].includes(a.status))
          throw new ConflictException('Return the asset or check its lifecycle state first');
        a.status = d.status;
        event = d.status === 'retired' ? 'RETIRED' : 'STATUS_CHANGED';
      } else if (action === 'dispose') {
        if (a.status !== 'retired' || pending)
          throw new ConflictException('Disposal requires a retired asset and a new request');
        details.set('disposalRequestedBy', ctx.user.email);
        event = 'DISPOSAL_REQUESTED';
      } else if (action === 'approve-disposal' || action === 'reject-disposal') {
        if (
          !permissionsFor(ctx.user.role).includes('features.read') ||
          !pending ||
          pending === ctx.user.email
        )
          throw new ForbiddenException('A different administrator must decide this request');
        details.delete('disposalRequestedBy');
        event = 'APPROVAL_DECISION';
        if (action === 'approve-disposal') {
          a.status = 'disposed';
          await log(ctx, a, 'DISPOSED', d.remarks, s, before, dataOf(a));
        }
      } else if (action === 'delete') {
        if (!permissionsFor(ctx.user.role).includes('features.read') || a.assignee)
          throw new ForbiddenException();
        a.isDeleted = true;
        event = 'DELETED';
      } else if (action === 'ticket') {
        if (!permissionsFor(ctx.user.role).includes('features.read')) throw new ForbiddenException();
        await ModuleRecord.create(
          [
            {
              org: a.org,
              register: 'tickets',
              key: 'asset-' + new Types.ObjectId(),
              values: {
                reference: 'T-' + new Types.ObjectId(),
                subject: d.remarks,
                assetTag: a.tag,
                requester: ctx.user.email,
                status: 'Open',
                priority: 'Normal',
              },
              createdBy: ctx.user.email,
              updatedBy: ctx.user.email,
            },
          ],
          { session: s },
        );
        event = 'MAINTENANCE_OPENED';
      } else throw new NotFoundException();
      a.set('details', details);
      a.version = (a.version ?? 0) + 1;
      a.updatedBy = ctx.user.email;
      await a.save({ session: s });
      await log(ctx, a, event, d.remarks, s, before, dataOf(a));
      return { id: a.assetId || a._id, version: a.version };
    });
  }
  @Post('assets/import')
  async bulkImport(@Req() req: Request, @Body() raw: unknown) {
    const ctx = await access(req, 'assets.write');
    const d = check(z.strictObject({ name: clean, data: z.string().max(2_000_000) }), raw);
    await seed(ctx.user.org);
    const workbook = new ExcelJS.Workbook();
    const buffer = Buffer.from(d.data, 'base64');
    if (/\.xlsx$/i.test(d.name)) await workbook.xlsx.load(buffer as never);
    else if (/\.csv$/i.test(d.name)) {
      const { Readable } = await import('node:stream');
      await workbook.csv.read(Readable.from([buffer]),{map:(value:string)=>value});
    } else throw new BadRequestException('Use CSV or XLSX');
    const sheet = workbook.worksheets[0];
    if (!sheet || sheet.rowCount > 1001 || sheet.columnCount > 100)
      throw new BadRequestException('Maximum 1,000 rows and 100 columns');
    const keys = Array.from({ length: sheet.columnCount }, (_, i) => sheet.getCell(1, i + 1).text.trim());
    if (!keys.includes('name') || !keys.includes('category'))
      throw new BadRequestException('Include name and category columns');
    const report = [];
    for (let row = 2; row <= sheet.rowCount; row++) {
      const values = Object.fromEntries(
        keys.map((k, i) => [k, sheet.getCell(row, i + 1).text.trim()]).filter(([, v]) => v),
      );
      const details = Object.fromEntries(
        Object.entries(values)
          .filter(([k]) => k.startsWith('details.'))
          .map(([k, v]) => [k.slice(8), v]),
      );
      try {
        const data = check(recordBody, {
          ...Object.fromEntries(Object.entries(values).filter(([k]) => !k.startsWith('details.'))),
          details,
        });
        const r = await mongoose.connection.transaction((s) => persist(ctx, data, s));
        report.push({ row, id: r.id });
      } catch (e) {
        report.push({
          row,
          error: e instanceof Error && !('code' in e) ? e.message : 'Duplicate or invalid asset identifiers',
        });
      }
    }
    return { report };
  }
  @Get('assets/:id/export/:format')
  async report(
    @Req() req: Request,
    @Param('id') id: string,
    @Param('format') format: string,
    @Res() res: Reply,
  ) {
    const ctx = await access(req);
    const a = await find(ctx, id);
    const history = await History.find({ org: a.org, asset: a._id }).sort({ createdAt: -1 }).lean();
    if (format === 'xlsx') {
      const book = new ExcelJS.Workbook();
      const sheet = book.addWorksheet('Asset history');
      sheet.addRow(['Time', 'Action', 'Actor', 'Remarks', 'Field', 'Old', 'New']);
      for (const e of history) {
        for (const c of e.changes?.length ? e.changes : [{ field: '', oldValue: '', newValue: '' }])
          sheet.addRow([
            e.createdAt,
            e.action || e.status,
            e.actor,
            e.reason,
            c.field,
            c.oldValue,
            c.newValue,
          ]);
      }
      res
        .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .header('Content-Disposition', 'attachment; filename=asset-history.xlsx')
        .send(Buffer.from(await book.xlsx.writeBuffer()));
      return;
    }
    if (format !== 'pdf') throw new NotFoundException();
    const result = await pdf(async (doc) => {
      doc.fontSize(20).text(a.name);
      doc.fontSize(10).text(a.assetId || a.tag);
      for (const [k, v] of Object.entries(dataOf(a))) doc.text(k + '  ' + masked(v));
      doc.moveDown().fontSize(14).text('Asset history');
      for (const h of history) {
        doc
          .fontSize(10)
          .text(h.createdAt.toISOString() + '  ' + (h.action || h.status) + '  ' + h.actor + '  ' + h.reason);
        for (const c of h.changes ?? []) doc.text(c.field + ': ' + c.oldValue + ' → ' + c.newValue);
      }
    });
    res.header('Content-Type', 'application/pdf').send(result);
  }
}
async function pdf(
  render: (doc: PDFKit.PDFDocument) => Promise<void>,
  options: PDFKit.PDFDocumentOptions = {},
): Promise<Buffer> {
  const doc = new PDFDocument(options),
    parts: Buffer[] = [];
  const output = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (b) => parts.push(b));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(parts)));
  });
  await render(doc);
  doc.end();
  return output;
}
async function labelPdf(items: Item[], size: string, fields: string[], phone: string) {
  const mm = 72 / 25.4;
  const sheet = size === 'A4';
  const [w, h] = sheet ? [70, 37.125] : size.split('×').map(Number);
  return pdf(
    async (doc) => {
      for (let i = 0; i < items.length; i++) {
        const a = items[i];
        if (i === 0 || !sheet || i % 24 === 0)
          doc.addPage({ size: sheet ? 'A4' : [w * mm, h * mm], margin: 0 });
        const x = sheet ? (i % 3) * w * mm : 0,
          y = sheet ? Math.floor((i % 24) / 3) * h * mm : 0;
        const side = Math.min(h * mm - 6, w * mm * 0.48);
        doc.image(await QRCode.toBuffer(a.qr!.value!, { width: 400, margin: 4 }), x + 2, y + 3, {
          width: side,
        });
        const info: Record<string, string | undefined | null> = {
          assetId: a.assetId || a.tag,
          name: a.name,
          serial: a.serial,
          category: a.category,
          site: a.site,
          phone,
        };
        let top = y + 5;
        if (fields.includes('logo')) {
          doc
            .save()
            .translate(x + side + 3, top)
            .scale(0.16)
            .roundedRect(0, 0, 64, 64, 15)
            .fill('#405beb')
            .path('M21 16v31h28V36H32V16z')
            .fill('white')
            .path('M44 16h7v7h-7z')
            .fill('#67e8f9')
            .restore();
          top += 12;
        }
        doc
          .fillColor('#151515')
          .fontSize(w < 50 ? 5 : 7)
          .text(
            fields
              .map((k) => info[k])
              .filter(Boolean)
              .join('\n'),
            x + side + 3,
            top,
            { width: w * mm - side - 7, height: h * mm - (top - y) - 3, ellipsis: true },
          );
      }
    },
    { autoFirstPage: false },
  );
}
