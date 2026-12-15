import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { isIP } from 'node:net';
import mongoose, { Schema } from 'mongoose';
import { z } from 'zod';
import { modulePages, registers, type Field } from './module-registry.js';

const recordSchema = new Schema({
  org: { type: String, required: true }, register: { type: String, required: true },
  key: { type: String, required: true }, values: { type: Map, of: String, required: true },
  archived: { type: Boolean, default: false }, revision: { type: Number, default: 0 },
  createdBy: { type: String, required: true }, updatedBy: { type: String, required: true },
}, { timestamps: true });
recordSchema.index({ org: 1, register: 1, key: 1 }, { unique: true });
recordSchema.index({ org: 1, register: 1, archived: 1, updatedAt: -1 });
export const ModuleRecord = mongoose.model('ModuleRecord', recordSchema);

const changeSchema = new Schema({
  org: { type: String, required: true }, register: { type: String, required: true },
  record: { type: Schema.Types.ObjectId, required: true }, action: { type: String, required: true },
  actor: { type: String, required: true },
}, { timestamps: true });
changeSchema.index({ org: 1, createdAt: -1 });
export const ModuleChange = mongoose.model('ModuleChange', changeSchema);
export type ModuleActor = { org: string; email: string };

export function getModule(id: string) {
  if (!Object.hasOwn(modulePages, id)) throw new NotFoundException('Workspace not found');
  return modulePages[id];
}

function validate(field: Field, input: unknown) {
  if (typeof input !== 'string') throw new BadRequestException(field.label + ' must be text');
  const value = input.trim();
  if (!value && !field.required) return '';
  if (!value || value.length > (field.key === 'notes' ? 2000 : 250)) throw new BadRequestException('Check ' + field.label);
  if (field.kind === 'enum' && !field.options?.includes(value)) throw new BadRequestException('Choose a valid ' + field.label);
  if (field.kind === 'number' && (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))) throw new BadRequestException(field.label + ' must be a whole number');
  if (field.key === 'vlan' && (Number(value) < 1 || Number(value) > 4094)) throw new BadRequestException('VLAN identifier must be 1–4094');
  if (field.kind === 'date' && !z.iso.date().safeParse(value).success) throw new BadRequestException('Enter a valid ' + field.label);
  if (field.kind === 'email' && !z.email().safeParse(value).success) throw new BadRequestException('Enter a valid ' + field.label);
  if (field.kind === 'ip' && !isIP(value)) throw new BadRequestException('Enter a valid IPv4 or IPv6 address');
  if (field.kind === 'mac' && !/^([\da-f]{2}[:-]){5}[\da-f]{2}$/i.test(value)) throw new BadRequestException('Enter a valid MAC address');
  if (field.kind === 'cidr') {
    const [address, prefix, extra] = value.split('/');
    const family = isIP(address);
    if (!family || extra !== undefined || !/^\d{1,3}$/.test(prefix ?? '') || Number(prefix) > (family === 4 ? 32 : 128)) {
      throw new BadRequestException('Enter a valid IPv4 or IPv6 CIDR range');
    }
  }
  return field.kind === 'mac' ? value.toLowerCase().replaceAll('-', ':') : field.kind === 'email' ? value.toLowerCase() : value;
}

export async function listRegister(org: string, register: string, filter?: Record<string, string>, view = 'active', page = 0) {
  const criteria = { org, register, archived: view === 'archived',
    ...Object.fromEntries(Object.entries(filter ?? {}).map(([key, value]) => ['values.' + key, value])) };
  const [records, total] = await Promise.all([
    ModuleRecord.find(criteria).sort({ updatedAt: -1, _id: -1 }).skip(page * 25).limit(25)
      .select('values revision archived updatedAt updatedBy').lean({ flattenMaps: true }),
    ModuleRecord.countDocuments(criteria),
  ]);
  return { records, total };
}

type Command = { action: 'create' | 'update' | 'archive' | 'restore'; id?: string; revision?: number; values?: Record<string, string> };
export async function writeRegister(id: string, actor: ModuleActor, command: Command,
  checkAssets: (tags: string[], session: mongoose.ClientSession) => Promise<void>,
  changed?: (tag:string,status:string,previous:string,reference:string,session:mongoose.ClientSession)=>Promise<void>) {
  const page = getModule(id);
  if (page.kind !== 'register') throw new BadRequestException('This workspace is read-only');
  const definition = registers[page.register];
  const saving = command.action === 'create' || command.action === 'update';
  const filter = page.filter ?? {};
  let values: Record<string, string> = {};
  if (saving) {
    const raw = command.values ?? {};
    if (Object.keys(raw).some(key => !definition.fields.some(field => field.key === key))) throw new BadRequestException('Unknown fields');
    values = Object.fromEntries(definition.fields.map(field => [field.key, validate(field, filter[field.key] ?? raw[field.key] ?? '')]));
    if (values.start && values.due && values.due < values.start) throw new BadRequestException('Due date must follow the start date');
    if (values.from && values.from === values.to) throw new BadRequestException('Choose two different assets');
  }
  const tags = [...new Set((definition.assetFields ?? []).map(key => values[key]).filter(Boolean))];
  const key = [values.type, values[definition.fields[0].key]].filter(Boolean).join('|').toLowerCase();
  try {
    return await mongoose.connection.transaction(async session => {
      if (tags.length) await checkAssets(tags, session);
      let previous='';let record;
      if (command.action === 'create') {
        [record] = await ModuleRecord.create([{ org: actor.org, register: page.register, key, values,
          createdBy: actor.email, updatedBy: actor.email }], { session });
      } else {
        if (!mongoose.isObjectIdOrHexString(command.id)) throw new NotFoundException('Record not found');
        const criteria = { _id: command.id, org: actor.org, register: page.register, archived: command.action === 'restore',
          ...Object.fromEntries(Object.entries(filter).map(([key, value]) => ['values.' + key, value])) };
        record = await ModuleRecord.findOne(criteria).session(session);
        if (!record) throw new NotFoundException('Record not found in this view');
        if (record.revision !== command.revision) throw new ConflictException('This record changed. Refresh and try again.');
        previous=record.values?.get('status')||'';
        if (saving) { record.key = key; record.set('values', values); }
        if (command.action === 'archive') record.archived = true;
        if (command.action === 'restore') record.archived = false;
        record.revision++;
        record.updatedBy = actor.email;
        await record.save({ session });
      }
      if(changed && saving && ['work','tickets'].includes(page.register) && values.assetTag && values.status!==previous)await changed(values.assetTag,values.status,previous,values.reference,session);
      await ModuleChange.create([{ org: actor.org, register: page.register, record: record._id,
        action: command.action, actor: actor.email }], { session });
      return { _id: record._id, revision: record.revision };
    });
  } catch (cause) {
    if (cause instanceof mongoose.mongo.MongoServerError && cause.code === 11000) throw new ConflictException('This reference already exists in the register');
    throw cause;
  }
}
