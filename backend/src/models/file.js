import mongoose from 'mongoose';
import { DOCUMENT_CATEGORIES } from '../constants/enums.js';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

/**
 * Metadata for every uploaded file. Binary content lives in object storage
 * (Cloudflare R2 / S3) or – in development – a private local folder.
 * Private files are only ever streamed through authenticated, permission-checked routes.
 */
const fileSchema = new Schema({
  originalName: { type: String, required: true, maxlength: 255 },
  storageKey: { type: String, required: true, unique: true },
  driver: { type: String, enum: ['local', 's3'], required: true },
  mimeType: { type: String, required: true },
  size: { type: Number, required: true },
  checksum: String,
  visibility: { type: String, enum: ['private', 'public'], default: 'private', index: true },
  category: { type: String, enum: DOCUMENT_CATEGORIES, default: 'other', index: true },
  title: { type: String, trim: true, maxlength: 200 },
  description: { type: String, trim: true, maxlength: 1000 },
  tags: [{ type: String, trim: true, maxlength: 60 }],
  module: { type: String, index: true }, // e.g. designs, site_reports, expenses, enquiries
  entityType: String,
  entityId: { type: ObjectId, index: true },
  project: { type: ObjectId, ref: 'Project', index: true },
  customer: { type: ObjectId, ref: 'Customer', index: true },
  uploadedBy: { type: ObjectId, ref: 'User' },
  uploadedVia: { type: String, enum: ['erp', 'public_form', 'system'], default: 'erp' },
  archivedAt: Date,
}, { timestamps: true });
fileSchema.index({ createdAt: -1 });

export const FileMetadata = model('FileMetadata', fileSchema);
