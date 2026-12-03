import mongoose from 'mongoose';
import {
  ADDITIONAL_WORK_STATUSES, ATTENDANCE_STATUSES, DPR_STATUSES, ISSUE_PRIORITIES, ISSUE_STATUSES,
  LABOUR_CATEGORIES, PAYMENT_METHODS, VISIT_STATUSES,
} from '../constants/enums.js';
import { historySchema } from './project.js';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

// ---------------- Labour ----------------
const labourSchema = new Schema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  type: { type: String, enum: ['worker', 'contractor'], default: 'worker' },
  category: { type: String, enum: LABOUR_CATEGORIES, required: true, index: true },
  phone: { type: String, trim: true, maxlength: 20 },
  contractor: { type: ObjectId, ref: 'Labour' }, // worker supplied by a contractor
  rateType: { type: String, enum: ['daily', 'agreed'], default: 'daily' },
  dailyRate: { type: Number, default: 0, min: 0 }, // paise
  overtimeHourlyRate: { type: Number, default: 0, min: 0 }, // paise
  agreedAmount: { type: Number, min: 0 }, // paise (contract/agreed work)
  projects: [{ type: ObjectId, ref: 'Project', index: true }],
  idProofNumber: { type: String, trim: true, maxlength: 60 },
  address: { type: String, trim: true, maxlength: 300 },
  status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
  notes: { type: String, trim: true, maxlength: 1000 },
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

const attendanceSchema = new Schema({
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  labour: { type: ObjectId, ref: 'Labour', required: true, index: true },
  date: { type: Date, required: true, index: true }, // normalised to 00:00 UTC
  status: { type: String, enum: ATTENDANCE_STATUSES, required: true },
  overtimeHours: { type: Number, default: 0, min: 0, max: 16 },
  rateSnapshot: { type: Number, default: 0 }, // paise/day at time of entry
  overtimeRateSnapshot: { type: Number, default: 0 },
  wage: { type: Number, default: 0 }, // paise computed on server
  notes: { type: String, trim: true, maxlength: 500 },
  recordedBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
attendanceSchema.index({ labour: 1, date: 1 }, { unique: true });

const labourPaymentSchema = new Schema({
  code: { type: String, required: true, unique: true },
  labour: { type: ObjectId, ref: 'Labour', required: true, index: true },
  project: { type: ObjectId, ref: 'Project', index: true },
  amount: { type: Number, required: true, min: 1 },
  date: { type: Date, required: true },
  method: { type: String, enum: PAYMENT_METHODS, required: true },
  reference: { type: String, trim: true, maxlength: 120 },
  periodFrom: Date,
  periodTo: Date,
  notes: { type: String, trim: true, maxlength: 1000 },
  expense: { type: ObjectId, ref: 'Expense' },
  recordedBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

// ---------------- Site operations ----------------
const dprSchema = new Schema({
  code: { type: String, required: true, unique: true },
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  date: { type: Date, required: true, index: true },
  workCategory: { type: String, trim: true, maxlength: 120 },
  stage: { type: ObjectId, ref: 'ProjectStage' },
  workCompleted: { type: String, required: true, trim: true, maxlength: 4000 },
  workLocation: { type: String, trim: true, maxlength: 300 },
  labourSummary: { type: String, trim: true, maxlength: 1000 },
  labourCount: { type: Number, min: 0, default: 0 },
  workHours: { type: Number, min: 0, max: 24 },
  labourCost: { type: Number, min: 0, default: 0 }, // paise (internal; hidden from customer shares)
  materialsUsed: { type: String, trim: true, maxlength: 2000 },
  deliveriesReceived: { type: String, trim: true, maxlength: 2000 },
  workQuantity: { type: String, trim: true, maxlength: 300 },
  supervisor: { type: ObjectId, ref: 'User' },
  observations: { type: String, trim: true, maxlength: 3000 },
  issues: { type: String, trim: true, maxlength: 3000 },
  nextDayPlan: { type: String, trim: true, maxlength: 2000 },
  weather: { type: String, trim: true, maxlength: 120 },
  photos: [{ type: ObjectId, ref: 'FileMetadata' }],
  status: { type: String, enum: DPR_STATUSES, default: 'draft', index: true },
  submittedAt: Date,
  reviewNote: String,
  reviewedBy: { type: ObjectId, ref: 'User' },
  reviewedAt: Date,
  stageProgressUpdate: { stage: { type: ObjectId, ref: 'ProjectStage' }, progress: Number },
  history: [historySchema],
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

const siteVisitSchema = new Schema({
  code: { type: String, required: true, unique: true },
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  scheduledAt: { type: Date, required: true, index: true },
  endAt: Date,
  visitor: { type: ObjectId, ref: 'User' },
  visitorName: { type: String, trim: true, maxlength: 160 },
  purpose: { type: String, required: true, trim: true, maxlength: 300 },
  instructions: { type: String, trim: true, maxlength: 2000 },
  status: { type: String, enum: VISIT_STATUSES, default: 'scheduled', index: true },
  observations: { type: String, trim: true, maxlength: 4000 },
  customerFeedback: { type: String, trim: true, maxlength: 2000 },
  issuesFound: { type: String, trim: true, maxlength: 2000 },
  recommendations: { type: String, trim: true, maxlength: 2000 },
  photos: [{ type: ObjectId, ref: 'FileMetadata' }],
  followUpDate: Date,
  completedAt: Date,
  notifyCustomer: { type: Boolean, default: false },
  linkedDpr: { type: ObjectId, ref: 'DailyWorkRegister' },
  enquiry: { type: ObjectId, ref: 'Enquiry' },
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

const siteIssueSchema = new Schema({
  code: { type: String, required: true, unique: true },
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, trim: true, maxlength: 4000 },
  priority: { type: String, enum: ISSUE_PRIORITIES, default: 'medium', index: true },
  responsible: { type: ObjectId, ref: 'User' },
  reportedBy: { type: ObjectId, ref: 'User' },
  reportedDate: { type: Date, default: Date.now },
  dueDate: Date,
  status: { type: String, enum: ISSUE_STATUSES, default: 'open', index: true },
  resolution: { type: String, trim: true, maxlength: 4000 },
  resolvedAt: Date,
  resolvedBy: { type: ObjectId, ref: 'User' },
  attachments: [{ type: ObjectId, ref: 'FileMetadata' }],
  history: [historySchema],
}, { timestamps: true });

const delaySchema = new Schema({
  code: { type: String, required: true, unique: true },
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  stage: { type: ObjectId, ref: 'ProjectStage' },
  activity: { type: String, required: true, trim: true, maxlength: 300 },
  reason: { type: String, required: true, trim: true, maxlength: 2000 },
  responsibleParty: { type: String, enum: ['acw', 'customer', 'supplier', 'contractor', 'weather', 'authority', 'other'], default: 'other' },
  delayDays: { type: Number, min: 0 },
  expectedImpact: { type: String, trim: true, maxlength: 2000 },
  originalDate: Date,
  revisedDate: Date,
  status: { type: String, enum: ['open', 'mitigated', 'resolved'], default: 'open', index: true },
  resolutionNotes: { type: String, trim: true, maxlength: 2000 },
  recordedBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

/**
 * Additional work / change requests. Never billable until the customer approval
 * is recorded (status customer_approved / in_progress / completed).
 */
const additionalWorkSchema = new Schema({
  code: { type: String, required: true, unique: true },
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  originalScope: { type: String, trim: true, maxlength: 2000 },
  requestedWork: { type: String, required: true, trim: true, maxlength: 4000 },
  requestedBy: { type: String, enum: ['customer', 'acw', 'site'], default: 'customer' },
  estimatedCost: { type: Number, default: 0, min: 0 }, // paise
  revisedEstimate: { type: ObjectId, ref: 'Estimate' },
  status: { type: String, enum: ADDITIONAL_WORK_STATUSES, default: 'requested', index: true },
  customerApproval: {
    approved: Boolean,
    approverName: String,
    method: { type: String, enum: ['in_person', 'whatsapp', 'email', 'phone', 'signed_document', 'other'] },
    date: Date,
    note: String,
    document: { type: ObjectId, ref: 'FileMetadata' },
    recordedBy: { type: ObjectId, ref: 'User' },
  },
  completedAt: Date,
  invoice: { type: ObjectId, ref: 'Invoice' },
  history: [historySchema],
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

export const Labour = model('Labour', labourSchema);
export const LabourAttendance = model('LabourAttendance', attendanceSchema);
export const LabourPayment = model('LabourPayment', labourPaymentSchema);
export const DailyWorkRegister = model('DailyWorkRegister', dprSchema);
export const SiteVisit = model('SiteVisit', siteVisitSchema);
export const SiteIssue = model('SiteIssue', siteIssueSchema);
export const DelayRecord = model('DelayRecord', delaySchema);
export const AdditionalWorkRequest = model('AdditionalWorkRequest', additionalWorkSchema);
