import mongoose from 'mongoose';
import { COMM_CHANNELS, COMM_STATUSES } from '../constants/enums.js';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

// ---------------- Notifications ----------------
const notificationSchema = new Schema({
  user: { type: ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, required: true }, // enquiry, assignment, site_visit, approval, design_revision, delay, invoice_due, overdue, integration_failure, system
  title: { type: String, required: true, maxlength: 200 },
  message: { type: String, maxlength: 1000 },
  link: String,
  priority: { type: String, enum: ['low', 'normal', 'high'], default: 'normal' },
  entityType: String,
  entityId: ObjectId,
  readAt: Date,
  dedupeKey: String,
}, { timestamps: true });
notificationSchema.index({ user: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ user: 1, dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } });

// ---------------- Communication ----------------
const communicationLogSchema = new Schema({
  code: { type: String, required: true, unique: true },
  customer: { type: ObjectId, ref: 'Customer', index: true },
  project: { type: ObjectId, ref: 'Project', index: true },
  channel: { type: String, enum: COMM_CHANNELS, required: true, index: true },
  direction: { type: String, enum: ['outbound', 'inbound', 'internal'], default: 'outbound' },
  purpose: { type: String, enum: ['quotation', 'invoice', 'receipt', 'site_report', 'project_update', 'reminder', 'general', 'design'], default: 'general' },
  subject: { type: String, trim: true, maxlength: 300 },
  body: { type: String, trim: true, maxlength: 5000 },
  recipient: { type: String, trim: true, maxlength: 200 },
  document: { type: { type: String }, id: ObjectId, number: String, file: { type: ObjectId, ref: 'FileMetadata' } },
  template: { type: ObjectId, ref: 'MessageTemplate' },
  status: { type: String, enum: COMM_STATUSES, default: 'logged', index: true },
  error: String,
  callDurationMinutes: Number,
  followUpDate: Date,
  sentBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
communicationLogSchema.index({ createdAt: -1 });

const messageTemplateSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 160 },
  key: { type: String, required: true, unique: true, trim: true },
  category: { type: String, enum: ['billing', 'collections', 'site_ops', 'design', 'quotation', 'general'], default: 'general' },
  channels: [{ type: String, enum: ['whatsapp', 'email'] }],
  whatsappTemplateName: { type: String, trim: true, maxlength: 120 }, // Meta-approved template name
  language: { type: String, default: 'en' },
  subject: { type: String, trim: true, maxlength: 300 },
  body: { type: String, required: true, maxlength: 4000 },
  variables: [String],
  active: { type: Boolean, default: true },
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

const whatsappMessageSchema = new Schema({
  communicationLog: { type: ObjectId, ref: 'CommunicationLog', index: true },
  to: { type: String, required: true },
  templateName: String,
  language: String,
  parameters: [String],
  bodyPreview: String,
  documentFile: { type: ObjectId, ref: 'FileMetadata' },
  providerMessageId: { type: String, index: true },
  status: { type: String, enum: ['queued', 'sent', 'delivered', 'read', 'failed', 'not_configured'], default: 'queued', index: true },
  statusHistory: [{ status: String, at: { type: Date, default: Date.now }, raw: Schema.Types.Mixed }],
  error: String,
  attempts: { type: Number, default: 0 },
  lastAttemptAt: Date,
  sentBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

// ---------------- Audit log (append-only) ----------------
const auditLogSchema = new Schema({
  actor: { type: ObjectId, ref: 'User', index: true },
  actorName: String,
  actorRole: String,
  action: { type: String, required: true, index: true },
  module: { type: String, index: true },
  entityType: String,
  entityId: { type: ObjectId, index: true },
  summary: { type: String, maxlength: 1000 },
  changes: Schema.Types.Mixed,
  ip: String,
  userAgent: String,
  success: { type: Boolean, default: true },
}, { timestamps: { createdAt: true, updatedAt: false } });
auditLogSchema.index({ createdAt: -1 });
for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete']) {
  auditLogSchema.pre(op, function preventMutation() {
    throw new Error('Audit logs are append-only');
  });
}

// ---------------- Counters (atomic document numbering) ----------------
const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });

// ---------------- Company settings (singleton) ----------------
const companySettingSchema = new Schema({
  key: { type: String, default: 'default', unique: true },
  company: {
    displayName: { type: String, default: 'ACW — Ajay Construction Works' },
    shortName: { type: String, default: 'ACW' },
    legalName: { type: String, default: 'Ajay Construction Works' },
    tagline: { type: String, default: 'Design · Construction · Materials' },
    principal: String,
    phone: String,
    alternatePhone: String,
    whatsapp: String,
    email: String,
    website: String,
    address: { line1: String, city: String, state: String, pincode: String },
    businessHours: String,
    serviceAreas: String,
    mapEmbedUrl: String,
    gstin: String,
    pan: String,
    registrationNumber: String,
    logoFile: { type: ObjectId, ref: 'FileMetadata' },
    signatureFile: { type: ObjectId, ref: 'FileMetadata' },
    yearEstablished: Number,
  },
  publicSite: {
    portfolioMode: { type: String, enum: ['approved_only', 'hidden'], default: 'approved_only' },
    showIndicativePrices: { type: Boolean, default: true },
    aboutIntro: String,
    philosophy: String,
    socialLinks: { facebook: String, instagram: String, youtube: String, linkedin: String },
  },
  tax: {
    gstEnabled: { type: Boolean, default: true },
    defaultTaxBp: { type: Number, default: 1800 },
    materialTaxBp: { type: Number, default: 0 },
    labourTaxBp: { type: Number, default: 0 },
    designTaxBp: { type: Number, default: 1800 },
    serviceTaxBp: { type: Number, default: 1800 },
    intraState: { type: Boolean, default: true },
    placeOfSupply: String,
  },
  numbering: {
    includeYear: { type: Boolean, default: true },
    padding: { type: Number, default: 3 },
    invoice: {
      material: { type: String, default: 'MAT-INV-' },
      labour: { type: String, default: 'LAB-INV-' },
      design: { type: String, default: 'DES-INV-' },
      service: { type: String, default: 'SRV-INV-' },
      additional: { type: String, default: 'ADD-INV-' },
    },
    estimate: { type: String, default: 'EST-' },
    receipt: { type: String, default: 'RCP-' },
    creditNote: { type: String, default: 'CN-' },
    customer: { type: String, default: 'CUS-' },
    project: { type: String, default: 'PRJ-' },
    enquiry: { type: String, default: 'ENQ-' },
  },
  currency: { type: String, default: 'INR' },
  units: { type: [String], default: undefined },
  invoiceDefaults: {
    dueDays: { type: Number, default: 15 },
    terms: { type: String, default: '1. Please quote the invoice number in all payment references.\n2. Material invoices reflect verified site-supplied quantities.\n3. Payments are due within the stated due date.' },
    footerNote: String,
  },
  estimateDefaults: {
    validityDays: { type: Number, default: 30 },
    terms: { type: String, default: '1. Rates are valid until the validity date stated above.\n2. Quantities are estimates; final billing follows actual site supply and measured work.\n3. Taxes as applicable.' },
  },
  bank: { bankName: String, branch: String, accountHolder: String, accountNumber: String, ifsc: String, upiId: String },
  paymentMethods: { type: [String], default: ['cash', 'bank_transfer', 'upi', 'cheque', 'other'] },
  notifications: {
    invoiceDueReminderDays: { type: Number, default: 3 },
    siteVisitReminderHours: { type: Number, default: 24 },
    notifyNewEnquiry: { type: Boolean, default: true },
    autoWhatsAppReminders: { type: Boolean, default: false },
  },
  documents: {
    pdfFooter: { type: String, default: 'This is a computer-generated document.' },
    showSignature: { type: Boolean, default: true },
  },
  security: {
    sessionTimeoutMinutes: { type: Number, default: 60 },
    ownerGoogleEmail: String,
  },
  theme: { density: { type: String, enum: ['comfortable', 'compact'], default: 'comfortable' } },
  updatedBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true, minimize: false });

const backupRecordSchema = new Schema({
  type: { type: String, enum: ['backup', 'export', 'restore'], required: true },
  scope: [String],
  file: { type: ObjectId, ref: 'FileMetadata' },
  documentCounts: Schema.Types.Mixed,
  size: Number,
  status: { type: String, enum: ['completed', 'failed'], default: 'completed' },
  error: String,
  note: String,
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

// ---------------- Public website content ----------------
const publicServiceSchema = new Schema({
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9-]+$/ },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  shortDescription: { type: String, trim: true, maxlength: 400 },
  description: { type: String, trim: true, maxlength: 5000 },
  included: [{ type: String, trim: true, maxlength: 300 }],
  benefits: [{ type: String, trim: true, maxlength: 300 }],
  icon: { type: String, default: 'Building2' },
  image: { type: ObjectId, ref: 'FileMetadata' },
  ctaLabel: { type: String, default: 'Request a Quote' },
  order: { type: Number, default: 0 },
  published: { type: Boolean, default: true },
  featured: { type: Boolean, default: false },
}, { timestamps: true });

const publicDesignSchema = new Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  style: { type: String, enum: ['modern', 'traditional', 'contemporary', 'minimal', 'other'], default: 'modern' },
  category: { type: String, enum: ['elevation', 'floor_plan', 'render_3d', 'interior', 'other'], default: 'elevation' },
  floors: String,
  plotSize: String,
  description: { type: String, trim: true, maxlength: 2000 },
  images: [{ type: ObjectId, ref: 'FileMetadata' }],
  featured: { type: Boolean, default: false },
  published: { type: Boolean, default: false },
  order: { type: Number, default: 0 },
}, { timestamps: true });

const testimonialSchema = new Schema({
  customerName: { type: String, required: true, trim: true, maxlength: 120 },
  location: { type: String, trim: true, maxlength: 120 },
  projectLabel: { type: String, trim: true, maxlength: 160 },
  quote: { type: String, required: true, trim: true, maxlength: 1500 },
  consentConfirmed: { type: Boolean, default: false },
  published: { type: Boolean, default: false },
}, { timestamps: true });

export const Notification = model('Notification', notificationSchema);
export const CommunicationLog = model('CommunicationLog', communicationLogSchema);
export const MessageTemplate = model('MessageTemplate', messageTemplateSchema);
export const WhatsAppMessage = model('WhatsAppMessage', whatsappMessageSchema);
export const AuditLog = model('AuditLog', auditLogSchema);
export const Counter = model('Counter', counterSchema);
export const CompanySetting = model('CompanySetting', companySettingSchema);
export const BackupRecord = model('BackupRecord', backupRecordSchema);
export const PublicService = model('PublicService', publicServiceSchema);
export const PublicDesign = model('PublicDesign', publicDesignSchema);
export const Testimonial = model('Testimonial', testimonialSchema);
