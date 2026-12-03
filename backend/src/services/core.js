import { Counter, CompanySetting, AuditLog, Notification, ProjectActivity, Project, User, Role } from '../models/index.js';
import { hasPermission } from '../constants/permissions.js';

// ---------------- Settings ----------------
let settingsCache = null;
let settingsCacheAt = 0;

export async function getSettings({ fresh = false } = {}) {
  if (!fresh && settingsCache && Date.now() - settingsCacheAt < 30_000) return settingsCache;
  let s = await CompanySetting.findOne({ key: 'default' }).lean();
  if (!s) {
    try {
      s = (await CompanySetting.create({ key: 'default' })).toObject();
    } catch (e) {
      if (e.code !== 11000) throw e;
      s = await CompanySetting.findOne({ key: 'default' }).lean();
    }
  }
  settingsCache = s;
  settingsCacheAt = Date.now();
  return s;
}
export const invalidateSettingsCache = () => { settingsCache = null; };

// ---------------- Numbering ----------------
/** Atomically increments and returns the next sequence for a key. */
export async function nextSequence(key, session) {
  const doc = await Counter.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session },
  );
  return doc.seq;
}

/**
 * Generates a document number such as MAT-INV-2026-045 using the configured
 * prefix. The year is the calendar year of the document date and sequences
 * restart per prefix + year. Counters are atomic ($inc) so numbers never collide.
 */
export async function generateNumber(prefix, { session, date = new Date(), padding } = {}) {
  const settings = await getSettings();
  const includeYear = settings.numbering?.includeYear !== false;
  const pad = padding ?? settings.numbering?.padding ?? 3;
  const year = new Date(date).getFullYear();
  const key = includeYear ? `${prefix}${year}` : prefix;
  const seq = await nextSequence(key, session);
  return `${prefix}${includeYear ? `${year}-` : ''}${String(seq).padStart(pad, '0')}`;
}

export async function prefixFor(kind) {
  const n = (await getSettings()).numbering || {};
  const map = {
    customer: n.customer || 'CUS-', project: n.project || 'PRJ-', enquiry: n.enquiry || 'ENQ-',
    estimate: n.estimate || 'EST-', receipt: n.receipt || 'RCP-', creditNote: n.creditNote || 'CN-',
  };
  return map[kind];
}

// ---------------- Audit ----------------
export async function audit(req, { action, module, entityType, entityId, summary, changes, success = true, actor }) {
  try {
    const u = actor || req?.user;
    await AuditLog.create({
      actor: u?._id,
      actorName: u?.name,
      actorRole: u?.roleName,
      action,
      module,
      entityType,
      entityId,
      summary,
      changes,
      success,
      ip: req?.ip,
      userAgent: req?.get?.('user-agent')?.slice(0, 300),
    });
  } catch (e) {
    console.error('[audit] failed to write audit log', e.message);
  }
}

// ---------------- Project activity feed ----------------
export async function logActivity({ project, type, message, actor, entityType, entityId }, session) {
  if (!project) return;
  await ProjectActivity.create([{ project, type, message, actor, entityType, entityId }], { session });
}

// ---------------- Notifications ----------------
export async function notifyUsers(userIds, payload) {
  const unique = [...new Set(userIds.filter(Boolean).map(String))];
  if (!unique.length) return;
  const docs = unique.map((user) => ({ user, ...payload, dedupeKey: payload.dedupeKey ? `${payload.dedupeKey}` : undefined }));
  try {
    await Notification.insertMany(docs, { ordered: false });
  } catch (e) {
    if (e.code !== 11000 && !e.writeErrors) console.error('[notify] failed', e.message);
  }
}

/** Notify every active user holding a permission (owner always included). */
export async function notifyPermission(permission, payload) {
  const roles = await Role.find({}).lean();
  const roleIds = roles.filter((r) => r.permissions.includes('*') || r.permissions.includes(permission)).map((r) => r._id);
  const users = await User.find({ status: 'active', role: { $in: roleIds } }).select('_id').lean();
  await notifyUsers(users.map((u) => u._id), payload);
}

// ---------------- Project scoping ----------------
/**
 * Returns null when the user may access every project, otherwise the list of
 * project ids the user is assigned to (manager or team member).
 */
export async function getProjectScope(req) {
  if (req._projectScope !== undefined) return req._projectScope;
  const u = req.user;
  if (!u) { req._projectScope = []; return []; }
  if (hasPermission(u, 'projects:view_all') || u.permissions.includes('*')) { req._projectScope = null; return null; }
  const projects = await Project.find({ $or: [{ manager: u._id }, { team: u._id }] }).select('_id').lean();
  req._projectScope = projects.map((p) => p._id);
  return req._projectScope;
}

/** Adds a project restriction to a filter for scoped users. */
export async function scopeFilter(req, filter = {}, field = 'project') {
  const scope = await getProjectScope(req);
  if (scope === null) return filter;
  if (filter[field]) {
    const requested = String(filter[field]);
    if (!scope.some((id) => String(id) === requested)) return { ...filter, [field]: { $in: [] } };
    return filter;
  }
  return { ...filter, [field]: { $in: scope } };
}

export async function assertProjectAccess(req, projectId) {
  const scope = await getProjectScope(req);
  if (scope === null) return true;
  if (!projectId || !scope.some((id) => String(id) === String(projectId))) {
    const { forbidden } = await import('../utils/AppError.js');
    throw forbidden('You are not assigned to this project');
  }
  return true;
}
