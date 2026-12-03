import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

const roleSchema = new Schema({
  key: { type: String, required: true, unique: true, trim: true, lowercase: true, match: /^[a-z0-9_]+$/ },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 500 },
  permissions: [{ type: String, trim: true }],
  isSystem: { type: Boolean, default: false },
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 200 },
  phone: { type: String, trim: true, maxlength: 20 },
  designation: { type: String, trim: true, maxlength: 120 },
  licenseNumber: { type: String, trim: true, maxlength: 80 },
  passwordHash: { type: String, select: false },
  role: { type: ObjectId, ref: 'Role', required: true },
  status: { type: String, enum: ['active', 'suspended', 'invited'], default: 'active', index: true },
  isOwner: { type: Boolean, default: false },
  googleLinked: { type: Boolean, default: false },
  failedLoginAttempts: { type: Number, default: 0, select: false },
  lockUntil: { type: Date, select: false },
  tokenVersion: { type: Number, default: 0 },
  lastLoginAt: Date,
  lastActiveAt: Date,
  passwordChangedAt: Date,
  avatarFile: { type: ObjectId, ref: 'FileMetadata' },
  notificationPrefs: {
    inApp: { type: Boolean, default: true },
    email: { type: Boolean, default: false },
  },
}, { timestamps: true });

userSchema.set('toJSON', {
  transform: (_doc, ret) => { delete ret.passwordHash; delete ret.failedLoginAttempts; delete ret.lockUntil; return ret; },
});

const sessionSchema = new Schema({
  user: { type: ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  revokedAt: Date,
  revokedReason: String,
  userAgent: String,
  ip: String,
  lastUsedAt: Date,
  rotatedFrom: { type: ObjectId, ref: 'Session' },
}, { timestamps: true });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

const invitationSchema = new Schema({
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  name: { type: String, trim: true },
  role: { type: ObjectId, ref: 'Role', required: true },
  projects: [{ type: ObjectId, ref: 'Project' }],
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  status: { type: String, enum: ['pending', 'accepted', 'revoked', 'expired'], default: 'pending', index: true },
  invitedBy: { type: ObjectId, ref: 'User', required: true },
  acceptedAt: Date,
  acceptedUser: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

const passwordResetSchema = new Schema({
  user: { type: ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  usedAt: Date,
  requestedIp: String,
  createdBy: { type: ObjectId, ref: 'User' },
}, { timestamps: true });

export const Role = model('Role', roleSchema);
export const User = model('User', userSchema);
export const Session = model('Session', sessionSchema);
export const Invitation = model('Invitation', invitationSchema);
export const PasswordResetToken = model('PasswordResetToken', passwordResetSchema);
