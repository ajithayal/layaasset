import { ConflictException, NotFoundException } from '@nestjs/common';
import mongoose, { Schema } from 'mongoose';

const rowSchema = new Schema({
  asset: { type: Schema.Types.ObjectId, required: true },
  tag: { type: String, required: true },
  name: { type: String, required: true },
  serial: String,
  location: String,
  assignee: String,
  result: { type: String, enum: ['pending', 'verified', 'missing', 'mismatch'], default: 'pending', required: true },
  condition: String,
  observedSerial: String,
  observedLocation: String,
  observedAssignee: String,
  note: String,
  checkedBy: String,
  checkedAt: Date,
  correction: String,
  approvedBy: String,
  approvedAt: Date,
}, { _id: false });

export const Audit = mongoose.model('Audit', new Schema({
  org: { type: String, required: true, index: true },
  name: { type: String, required: true },
  location: String,
  scheduledFor: { type: String, required: true },
  auditor: { type: String, required: true },
  createdBy: { type: String, required: true },
  completedBy: String,
  completedAt: Date,
  rows: { type: [rowSchema], required: true },
}, { timestamps: true }));

export type Finding = {
  tag: string;
  result: 'verified' | 'missing' | 'mismatch';
  condition?: string;
  observedSerial?: string;
  observedLocation?: string;
  observedAssignee?: string;
  note?: string;
};

function findAudit(org: string, id: string) {
  if (!mongoose.isObjectIdOrHexString(id)) throw new NotFoundException('Audit not found');
  return Audit.findOne({ org, _id: id });
}

export async function auditDetails(org: string, id: string) {
  const audit = await findAudit(org, id).select('-org -__v').lean();
  if (!audit) throw new NotFoundException('Audit not found');
  return audit;
}

export function changeAudit(org: string, id: string, actor: string,
  action: { finding: Finding } | { tag: string; correction: string } | { complete: true }) {
  return mongoose.connection.transaction(async session => {
    const audit = await findAudit(org, id).session(session);
    if (!audit) throw new NotFoundException('Audit not found');
    if (audit.completedAt) throw new ConflictException('Completed audits are read-only');
    if ('complete' in action) {
      if (audit.rows.some(row => row.result === 'pending' ||
        (row.result !== 'verified' && !row.approvedAt))) {
        throw new ConflictException('Verify all assets and approve corrective actions before completing');
      }
      audit.completedAt = new Date();
      audit.completedBy = actor;
    } else {
      const row = audit.rows.find(item => item.tag === ('finding' in action ? action.finding.tag : action.tag));
      if (!row) throw new NotFoundException('Asset tag is outside this audit');
      if ('finding' in action) {
        if (audit.auditor !== actor) throw new ConflictException('Only the assigned auditor can record findings');
        if (row.result !== 'pending') throw new ConflictException('An original finding already exists for this asset');
        const { tag: _tag, ...finding } = action.finding;
        Object.assign(row, finding, { checkedBy: actor, checkedAt: new Date() });
      } else {
        if (!row.checkedAt || row.result === 'verified' || row.approvedAt) {
          throw new ConflictException('Asset has no outstanding discrepancy');
        }
        if (row.checkedBy === actor) throw new ConflictException('A different administrator must approve the corrective action');
        row.correction = action.correction;
        row.approvedBy = actor;
        row.approvedAt = new Date();
      }
    }
    await audit.save({ session });
    return { _id: audit._id };
  });
}
