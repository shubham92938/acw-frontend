import mongoose from 'mongoose';
import { CUSTOMER_SOURCES, CUSTOMER_STATUSES, ENQUIRY_SOURCES, ENQUIRY_STATUSES } from '../constants/enums.js';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

const addressSchema = new Schema({
  line1: { type: String, trim: true, maxlength: 300 },
  city: { type: String, trim: true, maxlength: 100 },
  state: { type: String, trim: true, maxlength: 100 },
  pincode: { type: String, trim: true, maxlength: 10 },
}, { _id: false });

const customerSchema = new Schema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  phone: { type: String, required: true, trim: true, maxlength: 20 },
  phoneNormalized: { type: String, index: true },
  alternatePhone: { type: String, trim: true, maxlength: 20 },
  email: { type: String, trim: true, lowercase: true, maxlength: 200, index: true },
  address: addressSchema,
  gstin: { type: String, trim: true, uppercase: true, maxlength: 15 },
  notes: { type: String, trim: true, maxlength: 4000 },
  source: { type: String, enum: CUSTOMER_SOURCES, default: 'other' },
  status: { type: String, enum: CUSTOMER_STATUSES, default: 'active', index: true },
  assignedManager: { type: ObjectId, ref: 'User' },
  openingBalance: { type: Number, default: 0 }, // paise (positive = customer owes ACW)
  openingBalanceDate: Date,
  enquiry: { type: ObjectId, ref: 'Enquiry' },
  archivedAt: Date,
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
customerSchema.index({ name: 'text', phone: 'text', email: 'text' });
customerSchema.index({ createdAt: -1 });

const enquiryNoteSchema = new Schema({
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  by: { type: ObjectId, ref: 'User' },
  at: { type: Date, default: Date.now },
});

const enquirySchema = new Schema({
  reference: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  phone: { type: String, required: true, trim: true, maxlength: 20 },
  phoneNormalized: { type: String, index: true },
  email: { type: String, trim: true, lowercase: true, maxlength: 200 },
  service: { type: String, trim: true, maxlength: 120 },
  services: [{ type: String, trim: true, maxlength: 120 }],
  projectType: { type: String, trim: true, maxlength: 120 },
  location: { type: String, trim: true, maxlength: 300 },
  plotSize: { type: String, trim: true, maxlength: 120 },
  budgetRange: { type: String, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 5000 },
  preferredContact: { type: String, enum: ['phone', 'whatsapp', 'email'], default: 'phone' },
  subject: { type: String, trim: true, maxlength: 200 },
  referenceItem: { type: String, trim: true, maxlength: 200 }, // e.g. material or design the visitor enquired about
  attachments: [{ type: ObjectId, ref: 'FileMetadata' }],
  source: { type: String, enum: ENQUIRY_SOURCES, default: 'quote_form', index: true },
  sourcePage: { type: String, trim: true, maxlength: 300 },
  status: { type: String, enum: ENQUIRY_STATUSES, default: 'new', index: true },
  assignedTo: { type: ObjectId, ref: 'User' },
  notes: [enquiryNoteSchema],
  customer: { type: ObjectId, ref: 'Customer' },
  project: { type: ObjectId, ref: 'Project' },
  convertedAt: Date,
  convertedBy: { type: ObjectId, ref: 'User' },
  submittedAt: { type: Date, default: Date.now, index: true },
  ipHash: String,
  userAgent: { type: String, maxlength: 400 },
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

export const Customer = model('Customer', customerSchema);
export const Enquiry = model('Enquiry', enquirySchema);
