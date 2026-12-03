import mongoose from 'mongoose';
import { MATERIAL_CATEGORIES } from '../constants/enums.js';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

/**
 * IMPORTANT BUSINESS RULE
 * The material module is a CATALOGUE + PROJECT PLANNING + ACTUAL SUPPLY system.
 * It is NOT warehouse inventory: there is no stock, stock-in/out, warehouse
 * balance, reorder level, valuation, transfer or stock adjustment anywhere.
 */
const materialSchema = new Schema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true, maxlength: 200 },
  category: { type: String, enum: MATERIAL_CATEGORIES, required: true, index: true },
  description: { type: String, trim: true, maxlength: 2000 },
  brand: { type: String, trim: true, maxlength: 120 },
  grade: { type: String, trim: true, maxlength: 120 },
  unit: { type: String, required: true, trim: true, maxlength: 40 },
  currentRate: { type: Number, required: true, min: 0 }, // paise per unit (editable catalogue rate)
  rateUpdatedAt: Date,
  rateHistory: [{
    previousRate: Number,
    newRate: Number,
    effectiveDate: { type: Date, default: Date.now },
    note: { type: String, trim: true, maxlength: 500 },
    updatedBy: { type: ObjectId, ref: 'User' },
  }],
  image: { type: ObjectId, ref: 'FileMetadata' },
  preferredSupplier: { type: ObjectId, ref: 'Supplier' },
  status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
  notes: { type: String, trim: true, maxlength: 2000 },
  // Public catalogue (marketing only – not inventory)
  showOnPublicSite: { type: Boolean, default: false, index: true },
  publicIndicativePrice: { type: Number, min: 0 }, // paise; only shown when explicitly configured
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
materialSchema.index({ name: 1 });

const supplierSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 200 },
  contactPerson: { type: String, trim: true, maxlength: 120 },
  phone: { type: String, trim: true, maxlength: 20 },
  email: { type: String, trim: true, lowercase: true, maxlength: 200 },
  address: { type: String, trim: true, maxlength: 400 },
  gstin: { type: String, trim: true, uppercase: true, maxlength: 15 },
  notes: { type: String, trim: true, maxlength: 1000 },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

/** One planned material line for a project. Rate & quantity are preserved snapshots. */
const planSchema = new Schema({
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  material: { type: ObjectId, ref: 'Material', required: true },
  materialSnapshot: {
    code: String, name: String, category: String, brand: String, grade: String, unit: String,
  },
  plannedQtyMilli: { type: Number, required: true, min: 1 },
  projectRate: { type: Number, required: true, min: 0 }, // paise, locked project rate
  catalogueRateAtPlanning: { type: Number }, // paise, for variance reference
  rateSource: { type: String, enum: ['catalogue', 'override', 'estimate'], default: 'catalogue' },
  estimate: { type: ObjectId, ref: 'Estimate' },
  notes: { type: String, trim: true, maxlength: 1000 },
  status: { type: String, enum: ['active', 'cancelled'], default: 'active' },
  history: [{
    at: { type: Date, default: Date.now }, by: { type: ObjectId, ref: 'User' }, action: String, changes: Schema.Types.Mixed, note: String,
  }],
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
planSchema.index({ project: 1, material: 1, status: 1 });

/**
 * Actual material supplied to a site. Kept separately from the plan.
 * type = delivery (+qty), return (−qty) or correction (±qty, requires a reason).
 */
const supplySchema = new Schema({
  code: { type: String, required: true, unique: true },
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  planItem: { type: ObjectId, ref: 'ProjectMaterialPlan', index: true },
  material: { type: ObjectId, ref: 'Material', required: true, index: true },
  materialSnapshot: { code: String, name: String, category: String, brand: String, unit: String },
  type: { type: String, enum: ['delivery', 'return', 'correction'], default: 'delivery' },
  qtyMilli: { type: Number, required: true }, // signed
  rate: { type: Number, required: true, min: 0 }, // paise per unit actually applied
  transportCharge: { type: Number, default: 0, min: 0 }, // paise
  amount: { type: Number, required: true }, // paise = qty × rate (signed)
  supplyDate: { type: Date, required: true, index: true },
  supplier: { type: ObjectId, ref: 'Supplier' },
  supplierName: { type: String, trim: true, maxlength: 200 },
  challanNumber: { type: String, trim: true, maxlength: 80 },
  deliveryNotes: { type: String, trim: true, maxlength: 2000 },
  correctionReason: { type: String, trim: true, maxlength: 1000 },
  documents: [{ type: ObjectId, ref: 'FileMetadata' }],
  verifiedBy: { type: ObjectId, ref: 'User' },
  billingStatus: { type: String, enum: ['unbilled', 'invoiced', 'not_billable'], default: 'unbilled', index: true },
  invoice: { type: ObjectId, ref: 'Invoice' },
  recordedBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

export const Material = model('Material', materialSchema);
export const Supplier = model('Supplier', supplierSchema);
export const ProjectMaterialPlan = model('ProjectMaterialPlan', planSchema);
export const MaterialSupply = model('MaterialSupply', supplySchema);
