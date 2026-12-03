import mongoose from 'mongoose';
import { DESIGN_CATEGORIES, DESIGN_FLOORS, DESIGN_STATUSES } from '../constants/enums.js';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

/**
 * A Design groups every revision of one drawing (e.g. "Ground Floor Working Plan").
 * Versions are append-only: an approved version is never overwritten; a change
 * always creates a new version, preserving the full revision & approval history.
 */
const versionSchema = new Schema({
  version: { type: String, required: true }, // v1.0, v1.1, v2.0
  files: [{ type: ObjectId, ref: 'FileMetadata' }],
  notes: { type: String, trim: true, maxlength: 4000 },
  status: { type: String, enum: DESIGN_STATUSES, default: 'draft' },
  uploadedBy: { type: ObjectId, ref: 'User' },
  uploadedAt: { type: Date, default: Date.now },
  supersededAt: Date,
});

const approvalSchema = new Schema({
  version: { type: String, required: true },
  action: { type: String, enum: ['submitted', 'approved', 'rejected', 'revision_requested', 'archived', 'customer_approved', 'customer_rejected'], required: true },
  by: { type: ObjectId, ref: 'User' },
  at: { type: Date, default: Date.now },
  note: { type: String, trim: true, maxlength: 2000 },
  customerApproval: {
    approverName: String,
    method: { type: String, enum: ['in_person', 'whatsapp', 'email', 'phone', 'signed_document', 'other'] },
    date: Date,
    document: { type: ObjectId, ref: 'FileMetadata' },
  },
});

const designSchema = new Schema({
  code: { type: String, required: true, unique: true },
  project: { type: ObjectId, ref: 'Project', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  category: { type: String, enum: DESIGN_CATEGORIES, required: true, index: true },
  floor: { type: String, enum: DESIGN_FLOORS, default: 'not_applicable', index: true },
  description: { type: String, trim: true, maxlength: 4000 },
  designer: { type: ObjectId, ref: 'User' },
  status: { type: String, enum: DESIGN_STATUSES, default: 'draft', index: true },
  currentVersion: { type: String },
  approvedVersion: { type: String },
  versions: [versionSchema],
  approvals: [approvalSchema],
  revisionRequests: [{
    requestedBy: { type: ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
    note: { type: String, trim: true, maxlength: 2000 },
    source: { type: String, enum: ['internal', 'customer'], default: 'internal' },
    resolvedInVersion: String,
  }],
  sheetSpec: {
    scale: String,
    sheetNumber: String,
    structuralSignOff: String,
  },
  archivedAt: Date,
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

export const Design = model('Design', designSchema);
