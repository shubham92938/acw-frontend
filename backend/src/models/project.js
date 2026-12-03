import mongoose from 'mongoose';
import { PROJECT_STATUSES, PROJECT_TYPES, STAGE_STATUSES, TASK_STATUSES } from '../constants/enums.js';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

const historySchema = new Schema({
  at: { type: Date, default: Date.now },
  by: { type: ObjectId, ref: 'User' },
  action: { type: String, required: true },
  note: String,
  changes: Schema.Types.Mixed,
}, { _id: false });

const projectSchema = new Schema({
  code: { type: String, required: true, unique: true },
  name: { type: String, required: true, trim: true, maxlength: 200 },
  customer: { type: ObjectId, ref: 'Customer', required: true, index: true },
  projectType: { type: String, enum: PROJECT_TYPES, default: 'residential_house' },
  configuration: { type: String, trim: true, maxlength: 200 }, // e.g. G+2 · 4 BHK
  siteAddress: { type: String, trim: true, maxlength: 400 },
  city: { type: String, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 5000 },
  plotArea: { type: String, trim: true, maxlength: 80 },
  plotDimensions: { type: String, trim: true, maxlength: 80 },
  builtUpArea: { type: String, trim: true, maxlength: 80 },
  floors: { type: Number, min: 0, max: 50 },
  startDate: Date,
  expectedCompletionDate: Date,
  actualCompletionDate: Date,
  budget: { type: Number, default: 0 }, // paise
  budgetBreakdown: {
    design: { type: Number, default: 0 },
    material: { type: Number, default: 0 },
    labour: { type: Number, default: 0 },
    supervision: { type: Number, default: 0 },
    other: { type: Number, default: 0 },
  },
  status: { type: String, enum: PROJECT_STATUSES, default: 'planning', index: true },
  manager: { type: ObjectId, ref: 'User', index: true },
  team: [{ type: ObjectId, ref: 'User', index: true }],
  notes: { type: String, trim: true, maxlength: 5000 },
  enquiry: { type: ObjectId, ref: 'Enquiry' },
  materialPlanStatus: { type: String, enum: ['draft', 'finalized'], default: 'draft' },
  materialPlanFinalizedAt: Date,
  materialPlanFinalizedBy: { type: ObjectId, ref: 'User' },
  // Public portfolio (only displayed on the public website when isPublic = true)
  isPublic: { type: Boolean, default: false, index: true },
  publicProfile: {
    title: { type: String, trim: true, maxlength: 200 },
    summary: { type: String, trim: true, maxlength: 2000 },
    category: { type: String, trim: true, maxlength: 80 },
    location: { type: String, trim: true, maxlength: 200 },
    highlights: [{ type: String, trim: true, maxlength: 300 }],
    coverImage: { type: ObjectId, ref: 'FileMetadata' },
    gallery: [{ type: ObjectId, ref: 'FileMetadata' }],
    showStatus: { type: Boolean, default: true },
  },
  handover: {
    status: { type: String, enum: ['not_started', 'prepared', 'completed'], default: 'not_started' },
    checklist: [{ item: { type: String, trim: true }, done: { type: Boolean, default: false } }],
    handoverDate: Date,
    receivedBy: { type: String, trim: true, maxlength: 160 },
    notes: { type: String, trim: true, maxlength: 4000 },
    documents: [{ type: ObjectId, ref: 'FileMetadata' }],
    recordedBy: { type: ObjectId, ref: 'User' },
    finalInspectionDate: Date,
    finalInspectionNotes: { type: String, trim: true, maxlength: 4000 },
  },
  history: [historySchema],
  archivedAt: Date,
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });
projectSchema.index({ createdAt: -1 });

const stageSchema = new Schema({
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  order: { type: Number, default: 0 },
  description: { type: String, trim: true, maxlength: 2000 },
  responsible: [{ type: ObjectId, ref: 'User' }],
  plannedStart: Date,
  plannedEnd: Date,
  actualStart: Date,
  actualEnd: Date,
  progress: { type: Number, min: 0, max: 100, default: 0 },
  status: { type: String, enum: STAGE_STATUSES, default: 'not_started' },
  notes: { type: String, trim: true, maxlength: 4000 },
  photos: [{ type: ObjectId, ref: 'FileMetadata' }],
  completionRequest: { by: { type: ObjectId, ref: 'User' }, at: Date, note: String },
  approvedBy: { type: ObjectId, ref: 'User' },
  approvedAt: Date,
  history: [historySchema],
}, { timestamps: true });

const activitySchema = new Schema({
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  type: { type: String, required: true },
  message: { type: String, required: true, maxlength: 1000 },
  actor: { type: ObjectId, ref: 'User' },
  entityType: String,
  entityId: ObjectId,
}, { timestamps: true });
activitySchema.index({ project: 1, createdAt: -1 });

// Tasks, milestones and work assignments (labour / team) incl. completion approval
const workAssignmentSchema = new Schema({
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  stage: { type: ObjectId, ref: 'ProjectStage' },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, trim: true, maxlength: 3000 },
  isMilestone: { type: Boolean, default: false },
  assignedUsers: [{ type: ObjectId, ref: 'User' }],
  assignedLabour: [{ type: ObjectId, ref: 'Labour' }],
  startDate: Date,
  dueDate: Date,
  status: { type: String, enum: TASK_STATUSES, default: 'todo', index: true },
  completion: {
    requestedBy: { type: ObjectId, ref: 'User' },
    requestedAt: Date,
    note: String,
    photos: [{ type: ObjectId, ref: 'FileMetadata' }],
  },
  approvedBy: { type: ObjectId, ref: 'User' },
  approvedAt: Date,
  history: [historySchema],
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

export const Project = model('Project', projectSchema);
export const ProjectStage = model('ProjectStage', stageSchema);
export const ProjectActivity = model('ProjectActivity', activitySchema);
export const WorkAssignment = model('WorkAssignment', workAssignmentSchema);
export { historySchema };
