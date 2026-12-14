import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import mongoose, { Schema } from 'mongoose';

import type { Asset as AssetModel, History as HistoryModel } from './main.js';

export const preparation = ['Physical condition', 'Serial number', 'Charger', 'Operating system',
  'OS updates', 'Hostname', 'Directory join', 'Endpoint protection', 'Disk encryption', 'Approved software',
  'VPN', 'Email', 'Network connectivity', 'USB policy', 'Backup configuration', 'User login',
  'Asset label', 'Final IT verification'] as const;
export const equipmentItems = ['Laptop', 'Charger', 'Laptop bag', 'Mouse', 'Keyboard',
  'Monitor', 'Docking station', 'Headset', 'USB-C adapter', 'Other accessories'] as const;
export const laptopCategory = /^(laptops?|notebooks?|laptop \/ desktop)$/i;

const employeeSchema = new Schema({
  org: { type: String, required: true }, employeeId: { type: String, required: true },
  name: { type: String, required: true }, email: { type: String, required: true },
  manager: { type: String, required: true }, company: String, department: String, site: String,
  location: String, designation: String, phone: String, joiningDate: String, lastWorkingDate: String,
  status: { type: String, enum: ['active', 'inactive', 'resigned', 'terminated'], default: 'active' },
  revision: { type: Number, default: 0 },
}, { timestamps: true });
employeeSchema.index({ org: 1, employeeId: 1 }, { unique: true });
employeeSchema.index({ org: 1, email: 1 }, { unique: true });
export const Employee = mongoose.model('Employee', employeeSchema);

const requestSchema = new Schema({
  org: { type: String, required: true }, employee: { type: String, required: true },
  manager: { type: String, required: true }, creator: { type: String, required: true },
  kind: { type: String, enum: ['issue', 'return', 'replacement'], required: true },
  reason: { type: String, required: true }, stage: { type: String, required: true, default: 'manager' },
  requested: [String], previousItems: [String], issued: [String], returned: [String],
  previous: Schema.Types.ObjectId, reserved: Schema.Types.ObjectId,
  previousTag: String, reservedTag: String,
  managerApprover: String, itApprover: String, returnCondition: String, returnStatus: { type: String, enum: ['available', 'maintenance', 'retired'] as const },
  preparation: [{ item: String, disposition: String, by: String, at: Date }],
  events: [{ stage: String, actor: String, note: String, at: Date }],
  acknowledgedAt: Date, documentVersion: Number,
}, { timestamps: true });
requestSchema.index({ org: 1, employee: 1, createdAt: -1 });
export const EquipmentRequest = mongoose.model('EquipmentRequest', requestSchema);

type Actor = { org: string; email: string; it: boolean };
type Decision = {
  action: 'approve' | 'reject' | 'changes' | 'reserve' | 'prepare' | 'return-check' | 'acknowledge' | 'cancel';
  note?: string; tag?: string; oldTag?: string; serial?: string; condition?: string; destination?: 'available' | 'maintenance' | 'retired';
  checklist?: { item: string; disposition: 'completed' | 'not-applicable' }[];
  items?: string[]; previousItems?: string[]; migrationConfirmed?: boolean;
};
export function equipmentSelector(user: Actor) {
  return user.it ? { org: user.org } : {
    org: user.org, $or: [{ employee: user.email }, { manager: user.email }, { creator: user.email }],
  };
}

export function processEquipment(Asset: typeof AssetModel, History: typeof HistoryModel,
  id: string, user: Actor, input: Decision) {
  if (!mongoose.isObjectIdOrHexString(id)) throw new NotFoundException();
  return mongoose.connection.transaction(async session => {
    const request = await EquipmentRequest.findOne({ ...equipmentSelector(user), _id: id }).session(session);
    if (!request) throw new NotFoundException('Request not found');
    const previous = request.previous ? await Asset.findOne({ org: user.org, _id: request.previous }).select('+details').session(session) : null;
    const reserved = request.reserved ? await Asset.findOne({ org: user.org, _id: request.reserved }).select('+details').session(session) : null;
    const by = user.email;
    const decision = input.action === 'approve' || input.action === 'reject' || input.action === 'changes';
    if (decision) {
      if (by === request.employee || by === request.creator) throw new ForbiddenException('Self-approval is not permitted');
      const managerStage = request.stage === 'manager';
      const authorized = managerStage ? by === request.manager : request.stage === 'it' && user.it && by !== request.managerApprover;
      if (!authorized) throw new ForbiddenException('This approval requires the designated approver');
      if (!input.note) throw new BadRequestException('Add a decision comment');
      if (input.action === 'reject') request.stage = 'rejected';
      else if (input.action === 'changes') request.stage = 'changes-requested';
      else if (managerStage) { request.managerApprover = by; request.stage = 'it'; }
      else { request.itApprover = by; request.stage = 'approved'; }
    } else if (input.action === 'reserve') {
      if (!user.it) throw new ForbiddenException();
      if (request.kind === 'return' || !['approved', 'awaiting-inventory'].includes(request.stage)) throw new ConflictException('Reservation is unavailable at this stage');
      if (!input.tag) request.stage = 'awaiting-inventory';
      else {
        const asset = await Asset.findOne({ org: user.org, tag: input.tag, category: laptopCategory,
          status: 'available', reservation: null }).session(session);
        if (!asset) throw new ConflictException('Laptop is unavailable');
        asset.reservation = request._id;
        await asset.save({ session });
        request.reserved = asset._id;
        request.reservedTag = asset.tag;
        request.stage = 'reserved';
      }
    } else if (input.action === 'prepare') {
      if (!user.it) throw new ForbiddenException();
      if (request.stage !== 'reserved') throw new ConflictException('Reserve a laptop first');
      if (!input.checklist || input.checklist.length !== preparation.length ||
          new Set(input.checklist.map(entry => entry.item)).size !== preparation.length ||
          preparation.some(item => !input.checklist!.some(entry => entry.item === item)) ||
          input.checklist.find(entry => entry.item === 'Final IT verification')?.disposition !== 'completed') {
        throw new BadRequestException('Confirm every preparation item and complete final IT verification');
      }
      if (request.kind === 'replacement' && !input.migrationConfirmed) throw new BadRequestException('Confirm approved backup and migration handling');
      request.preparation = input.checklist.map(entry => ({ ...entry, by, at: new Date() })) as typeof request.preparation;
      request.issued = [...new Set(input.items ?? [])];
      request.stage = request.kind === 'replacement' ? 'old-return' : 'acknowledgement';
    } else if (input.action === 'return-check') {
      if (!user.it) throw new ForbiddenException();
      if (!(request.kind === 'return' && request.stage === 'approved') && request.stage !== 'old-return') {
        throw new ConflictException('Return inspection is unavailable at this stage');
      }
      if (!previous || previous.status !== 'assigned' || previous.assignee !== request.employee ||
          input.oldTag !== previous.tag || (previous.serial && input.serial !== previous.serial)) {
        throw new ConflictException('The old laptop tag or serial does not match the assignment');
      }
      if (request.previousItems.some(item => !(input.previousItems ?? []).includes(item))) {
        throw new ConflictException('Issued accessories are still outstanding');
      }
      if (!input.condition || !input.destination || !input.note) throw new BadRequestException('Record inspection, destination and data handling');
      request.returned = input.previousItems ?? [];
      request.returnCondition = input.condition;
      request.returnStatus = input.destination;
      request.stage = 'acknowledgement';
    } else if (input.action === 'cancel') {
      if (!user.it && request.creator !== by && request.employee !== by) throw new ForbiddenException();
      if (['completed', 'cancelled', 'rejected'].includes(request.stage)) throw new ConflictException('Request is already closed');
      if (reserved?.reservation?.equals(request._id)) {
        reserved.reservation = undefined;
        await reserved.save({ session });
      }
      request.stage = 'cancelled';
    } else {
      if (request.stage !== 'acknowledgement') throw new ConflictException('Equipment is not ready for acknowledgement');
      if (by !== request.employee) throw new ForbiddenException('Only the employee can acknowledge handover');
      const employee = await Employee.findOneAndUpdate({ org: user.org, email: by }, { $inc: { revision: 1 } }, { session });
      if (!employee || (request.kind !== 'return' && employee.status !== 'active')) throw new ConflictException('Employee is unavailable');
      if (request.kind !== 'issue') {
        if (!previous || previous.status !== 'assigned' || previous.assignee !== by || !request.returnStatus) throw new ConflictException('Previous assignment changed');
        previous.status = request.returnStatus;
        previous.assignee = undefined;
        previous.issuedEquipment = [];
        previous.version=(previous.version||0)+1;previous.updatedBy=by;
        previous.details?.delete('holder');previous.details?.delete('assignTo');
        const {assignments}=await import('./profile.js');
        await assignments.updateOne({org:user.org,asset:previous._id,returned:null},{returned:new Date()},{session});
        await previous.save({ session });
        await History.create([{ org: user.org, asset: previous._id, previous: 'assigned', status: previous.status,
          previousAssignee: by, actor: by, reason: 'Equipment return ' + id }], { session });
      }
      if (request.kind !== 'return') {
        if (!reserved || reserved.status !== 'available' || !reserved.reservation?.equals(request._id)) throw new ConflictException('Reservation changed');
        if (await Asset.exists({ org: user.org, assignee: by, status: 'assigned', category: laptopCategory }).session(session)) {
          throw new ConflictException('Employee already has a laptop');
        }
        reserved.status = 'assigned';
        reserved.assignee = by;
        reserved.issuedEquipment = [...request.issued];
        reserved.version=(reserved.version||0)+1;reserved.updatedBy=by;reserved.set('details.holder',by);reserved.set('details.assignTo','Employee');
        const {assignments}=await import('./profile.js');
        await assignments.create([{org:user.org,asset:reserved._id,holder:by,type:'Employee',from:new Date(),createdBy:by,company:reserved.company,site:reserved.site}],{session});
        reserved.reservation = undefined;
        await reserved.save({ session });
        await History.create([{ org: user.org, asset: reserved._id, previous: 'available', status: 'assigned',
          assignee: by, actor: by, reason: 'Equipment handover ' + id }], { session });
      }
      request.stage = 'completed';
      request.acknowledgedAt = new Date();
      request.documentVersion = 1;
    }
    if(decision && previous)await History.create([{org:user.org,asset:previous._id,company:previous.company,site:previous.site,status:previous.status,actor:by,action:'APPROVAL_DECISION',reason:input.note||input.action,changes:[{field:'approval',oldValue:'Pending',newValue:input.action}]}],{session});
    if(request.stage==='completed' && request.kind==='replacement' && previous && reserved){
      for(const item of [previous,reserved])await History.create([{org:user.org,asset:item._id,company:item.company,site:item.site,status:item.status,actor:by,action:'REPLACED',reason:'Equipment replacement '+id,changes:[{field:'issued asset',oldValue:previous.tag,newValue:reserved.tag}]}],{session});
    }
    request.events.push({ stage: request.stage, actor: by, note: input.note, at: new Date() });
    await request.save({ session });
    return { _id: request._id, stage: request.stage };
  });
}
