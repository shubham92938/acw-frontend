import { env } from '../config/env.js';
import { DEFAULT_ROLES } from '../constants/permissions.js';
import { DEFAULT_MESSAGE_TEMPLATES, DEFAULT_SERVICES } from '../constants/content.js';
import { MessageTemplate, PublicService, Role, User } from '../models/index.js';
import { getSettings } from './core.js';
import { hashPassword, passwordPolicyError } from './auth.js';

/** Idempotent: creates system roles, default settings, templates and public service content. */
export async function ensureBaseData({ quiet = false } = {}) {
  for (const r of DEFAULT_ROLES) {
    const existing = await Role.findOne({ key: r.key });
    if (!existing) await Role.create(r);
    else if (r.key === 'owner' && !existing.permissions.includes('*')) {
      existing.permissions = ['*'];
      await existing.save();
    }
  }
  await getSettings({ fresh: true });
  for (const t of DEFAULT_MESSAGE_TEMPLATES) {
    if (!(await MessageTemplate.exists({ key: t.key }))) await MessageTemplate.create(t);
  }
  if ((await PublicService.countDocuments()) === 0) await PublicService.insertMany(DEFAULT_SERVICES);

  // Create the owner account from environment if none exists
  if (!(await User.exists({ isOwner: true })) && process.env.OWNER_EMAIL && process.env.OWNER_PASSWORD) {
    const policy = passwordPolicyError(process.env.OWNER_PASSWORD);
    if (policy) {
      console.warn(`[bootstrap] OWNER_PASSWORD rejected: ${policy}`);
    } else {
      const role = await Role.findOne({ key: 'owner' });
      await User.create({
        name: process.env.OWNER_NAME || 'ACW Owner',
        email: process.env.OWNER_EMAIL.toLowerCase(),
        passwordHash: await hashPassword(process.env.OWNER_PASSWORD),
        role: role._id,
        isOwner: true,
        designation: 'Owner',
      });
      if (!quiet && !env.isTest) console.log(`[bootstrap] Owner account created for ${process.env.OWNER_EMAIL}`);
    }
  }
}
