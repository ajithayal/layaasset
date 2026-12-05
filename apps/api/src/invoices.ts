import mongoose, { Schema } from 'mongoose';

const invoiceSchema = new Schema({
  org: { type: String, required: true },
  number: { type: String, required: true },
  date: { type: String, required: true },
  supplier: { type: String, required: true },
  supplierGstin: String, company: String, companyGstin: String, category: String, description: String,
  quantity: { type: Number, required: true },
  unitMinor: { type: Number, required: true },
  cgstMinor: Number, sgstMinor: Number, igstMinor: Number,
  taxableMinor: Number, taxMinor: Number, totalMinor: Number,
  currency: { type: String, required: true },
  warranty: String, remarks: String,
  assetIds: [{ type: Schema.Types.ObjectId, ref: 'Asset' }],
  createdBy: String, updatedBy: String,
}, { timestamps: true });
invoiceSchema.index({ org: 1, supplier: 1, number: 1 }, { unique: true });
export const Invoice = mongoose.model('Invoice', invoiceSchema);
