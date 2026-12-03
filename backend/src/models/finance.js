import mongoose from 'mongoose';
import {
  ESTIMATE_CATEGORIES, ESTIMATE_SECTIONS, ESTIMATE_STATUSES, EXPENSE_CATEGORIES, EXPENSE_STATUSES,
  INVOICE_CATEGORIES, INVOICE_STATUSES, PAYMENT_METHODS,
} from '../constants/enums.js';
import { historySchema } from './project.js';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

/** Snapshot of a financial line. All money in paise, quantity in thousandths. */
const lineSchema = new Schema({
  description: { type: String, required: true, maxlength: 500 },
  section: { type: String, enum: [...ESTIMATE_SECTIONS, null], default: null },
  unit: String,
  qtyMilli: { type: Number, required: true },
  rate: { type: Number, required: true },
  discountBp: { type: Number, default: 0 },
  taxBp: { type: Number, default: 0 },
  gross: { type: Number, required: true },
  discount: { type: Number, required: true },
  taxable: { type: Number, required: true },
  tax: { type: Number, required: true },
  total: { type: Number, required: true },
  material: { type: ObjectId, ref: 'Material' },
  catalogueRate: Number, // catalogue rate at the moment the snapshot was taken
  rateSource: { type: String, enum: ['catalogue', 'override', 'manual', 'supply', 'estimate'], default: 'manual' },
  supply: { type: ObjectId, ref: 'MaterialSupply' },
  additionalWork: { type: ObjectId, ref: 'AdditionalWorkRequest' },
  reference: String, // e.g. SUP-2026-0009 challan / billing period
}, { _id: true });

const totalsSchema = new Schema({
  subtotal: { type: Number, default: 0 },
  discountTotal: { type: Number, default: 0 },
  taxableTotal: { type: Number, default: 0 },
  taxTotal: { type: Number, default: 0 },
  grandTotal: { type: Number, default: 0 },
}, { _id: false });

const partySnapshot = new Schema({
  name: String, code: String, phone: String, email: String, address: String, gstin: String,
}, { _id: false });

// ---------------- Estimates / Quotations ----------------
const estimateVersionSchema = new Schema({
  version: { type: Number, required: true },
  status: { type: String, enum: ESTIMATE_STATUSES, default: 'draft' },
  issueDate: { type: Date, default: Date.now },
  validUntil: Date,
  items: [lineSchema],
  totals: totalsSchema,
  notes: { type: String, maxlength: 4000 },
  terms: { type: String, maxlength: 6000 },
  createdBy: { type: ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now },
  sentAt: Date,
  sentVia: [String],
  customerResponse: {
    status: { type: String, enum: ['accepted', 'rejected', 'negotiating', null], default: null },
    note: String,
    at: Date,
    recordedBy: { type: ObjectId, ref: 'User' },
  },
});

const estimateSchema = new Schema({
  number: { type: String, required: true, unique: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  category: { type: String, enum: ESTIMATE_CATEGORIES, default: 'combined' },
  customer: { type: ObjectId, ref: 'Customer', required: true, index: true },
  project: { type: ObjectId, ref: 'Project', index: true },
  enquiry: { type: ObjectId, ref: 'Enquiry' },
  status: { type: String, enum: ESTIMATE_STATUSES, default: 'draft', index: true },
  currentVersion: { type: Number, default: 1 },
  versions: [estimateVersionSchema],
  customerSnapshot: partySnapshot,
  approvedVersion: Number,
  approvedAt: Date,
  approvedBy: { type: ObjectId, ref: 'User' },
  conversions: [{
    type: { type: String, enum: ['material_plan', 'invoice', 'project'] },
    at: { type: Date, default: Date.now },
    by: { type: ObjectId, ref: 'User' },
    ref: ObjectId,
    note: String,
  }],
  duplicatedFrom: { type: ObjectId, ref: 'Estimate' },
  history: [historySchema],
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

// ---------------- Invoices ----------------
const invoiceSchema = new Schema({
  number: { type: String }, // assigned on issue (gap-free per prefix/year)
  draftRef: { type: String, required: true, unique: true },
  category: { type: String, enum: INVOICE_CATEGORIES, required: true, index: true },
  customer: { type: ObjectId, ref: 'Customer', required: true, index: true },
  project: { type: ObjectId, ref: 'Project', index: true },
  estimate: { type: ObjectId, ref: 'Estimate' },
  invoiceDate: { type: Date, required: true },
  dueDate: { type: Date, required: true, index: true },
  items: [lineSchema],
  totals: totalsSchema,
  amountPaid: { type: Number, default: 0 },
  creditedAmount: { type: Number, default: 0 },
  outstanding: { type: Number, default: 0, index: true },
  status: { type: String, enum: INVOICE_STATUSES, default: 'draft', index: true },
  notes: { type: String, maxlength: 4000 },
  terms: { type: String, maxlength: 6000 },
  billingPeriod: { from: Date, to: Date },
  instalments: [{ label: String, percent: Number, amount: Number }], // informational (design invoices)
  customerSnapshot: partySnapshot,
  projectSnapshot: { name: String, code: String, siteAddress: String },
  companySnapshot: Schema.Types.Mixed,
  issuedAt: Date,
  issuedBy: { type: ObjectId, ref: 'User' },
  cancelledAt: Date,
  cancelledBy: { type: ObjectId, ref: 'User' },
  cancellationReason: String,
  acknowledgement: {
    acknowledged: { type: Boolean, default: false },
    at: Date,
    acknowledgedByName: String,
    method: String,
    note: String,
    recordedBy: { type: ObjectId, ref: 'User' },
  },
  remindersSent: [{ at: Date, channel: String, by: { type: ObjectId, ref: 'User' }, status: String }],
  history: [historySchema],
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
invoiceSchema.index({ number: 1 }, { unique: true, partialFilterExpression: { number: { $type: 'string' } } });
invoiceSchema.index({ customer: 1, status: 1 });

// ---------------- Payments ----------------
const paymentSchema = new Schema({
  receiptNumber: { type: String, required: true, unique: true },
  customer: { type: ObjectId, ref: 'Customer', required: true, index: true },
  project: { type: ObjectId, ref: 'Project', index: true },
  amount: { type: Number, required: true, min: 1 }, // paise
  date: { type: Date, required: true, index: true },
  method: { type: String, enum: PAYMENT_METHODS, required: true },
  reference: { type: String, trim: true, maxlength: 120 },
  notes: { type: String, trim: true, maxlength: 2000 },
  attachments: [{ type: ObjectId, ref: 'FileMetadata' }],
  allocations: [{
    invoice: { type: ObjectId, ref: 'Invoice', required: true },
    invoiceNumber: String,
    amount: { type: Number, required: true, min: 1 },
    allocatedAt: { type: Date, default: Date.now },
    allocatedBy: { type: ObjectId, ref: 'User' },
  }],
  allocatedAmount: { type: Number, default: 0 },
  unallocatedAmount: { type: Number, default: 0, index: true },
  isAdvance: { type: Boolean, default: false },
  status: { type: String, enum: ['recorded', 'voided'], default: 'recorded', index: true },
  voidedAt: Date,
  voidedBy: { type: ObjectId, ref: 'User' },
  voidReason: String,
  idempotencyKey: { type: String },
  customerSnapshot: partySnapshot,
  recordedBy: { type: ObjectId, ref: 'User' },
  history: [historySchema],
}, { timestamps: true });
paymentSchema.index({ idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });

// ---------------- Credit notes ----------------
const creditNoteSchema = new Schema({
  number: { type: String, required: true, unique: true },
  invoice: { type: ObjectId, ref: 'Invoice', required: true, index: true },
  invoiceNumber: String,
  customer: { type: ObjectId, ref: 'Customer', required: true, index: true },
  project: { type: ObjectId, ref: 'Project' },
  date: { type: Date, required: true },
  amount: { type: Number, required: true, min: 1 },
  reason: { type: String, required: true, trim: true, maxlength: 2000 },
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

// ---------------- Manual ledger adjustments (authorised, audited) ----------------
const ledgerAdjustmentSchema = new Schema({
  customer: { type: ObjectId, ref: 'Customer', required: true, index: true },
  project: { type: ObjectId, ref: 'Project' },
  date: { type: Date, required: true },
  direction: { type: String, enum: ['debit', 'credit'], required: true },
  amount: { type: Number, required: true, min: 1 },
  reason: { type: String, required: true, trim: true, maxlength: 2000 },
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

// ---------------- Expenses (internal outflows; never inventory) ----------------
const expenseSchema = new Schema({
  code: { type: String, required: true, unique: true },
  project: { type: ObjectId, ref: 'Project', index: true },
  category: { type: String, enum: EXPENSE_CATEGORIES, required: true, index: true },
  description: { type: String, required: true, trim: true, maxlength: 1000 },
  amount: { type: Number, required: true, min: 1 },
  date: { type: Date, required: true, index: true },
  paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
  paymentReference: { type: String, trim: true, maxlength: 120 },
  paidTo: { type: String, required: true, trim: true, maxlength: 200 },
  receipts: [{ type: ObjectId, ref: 'FileMetadata' }],
  notes: { type: String, trim: true, maxlength: 2000 },
  billable: { type: Boolean, default: false },
  status: { type: String, enum: EXPENSE_STATUSES, default: 'pending', index: true },
  approvedBy: { type: ObjectId, ref: 'User' },
  approvedAt: Date,
  rejectionReason: String,
  labourPayment: { type: ObjectId, ref: 'LabourPayment' },
  recordedBy: { type: ObjectId, ref: 'User' },
  history: [historySchema],
}, { timestamps: true });

export const Estimate = model('Estimate', estimateSchema);
export const Invoice = model('Invoice', invoiceSchema);
export const Payment = model('Payment', paymentSchema);
export const CreditNote = model('CreditNote', creditNoteSchema);
export const LedgerAdjustment = model('LedgerAdjustment', ledgerAdjustmentSchema);
export const Expense = model('Expense', expenseSchema);
