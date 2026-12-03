import { z } from 'zod';
import { env } from '../config/env.js';
import { ALL_PERMISSIONS, MODULES, SPECIAL_PERMISSIONS, ACTIONS } from '../constants/permissions.js';
import { AuditLog, Invitation, Project, Role, Session, User } from '../models/index.js';
import { sha256 } from '../middleware/auth.js';
import { publicUser, randomToken, revokeAllSessions } from '../services/auth.js';
import { audit } from '../services/core.js';
import { sendEmail } from '../integrations/email.js';
import { AppError, notFound } from '../utils/AppError.js';
import { assertObjectId, created, dateRangeFilter, ok, paginate, parsePagination, searchFilter, sendCsv } from '../utils/http.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const schemas = {
  invite: z.object({
    email: z.string().trim().toLowerCase().email(),
    name: z.string().trim().max(120).optional(),
    role: objectId,
    projects: z.array(objectId).max(100).optional(),
  }),
  updateMember: z.object({
    name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(20).optional().or(z.literal('')),
    designation: z.string().trim().max(120).optional().or(z.literal('')),
    role: objectId.optional(),
    projects: z.array(objectId).max(200).optional(),
  }),
  status: z.object({ status: z.enum(['active', 'suspended']) }),
  role: z.object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(500).optional(),
    permissions: z.array(z.string()).max(400),
  }),
  updateProfile: z.object({
    name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(20).optional().or(z.literal('')),
    designation: z.string().trim().max(120).optional().or(z.literal('')),
    licenseNumber: z.string().trim().max(80).optional().or(z.literal('')),
    notificationPrefs: z.object({ inApp: z.boolean(), email: z.boolean() }).partial().optional(),
  }),
};

// ---------------- Members ----------------
export async function listMembers(req, res) {
  const filter = { ...searchFilter(req.query.q, ['name', 'email', 'phone', 'designation']) };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.role) filter.role = assertObjectId(req.query.role, 'role');
  const users = await User.find(filter).populate('role', 'name key').sort({ isOwner: -1, name: 1 }).lean();
  const projects = await Project.find({ archivedAt: null, status: { $nin: ['completed', 'handed_over', 'cancelled'] } }).select('name code manager team').lean();
  const pending = await Invitation.find({ status: 'pending', expiresAt: { $gt: new Date() } }).populate('role', 'name').populate('invitedBy', 'name').sort({ createdAt: -1 }).lean();
  const items = users.map((u) => ({
    ...publicUser(u),
    lastActiveAt: u.lastActiveAt,
    projects: projects.filter((p) => String(p.manager) === String(u._id) || (p.team || []).some((t) => String(t) === String(u._id))).map((p) => ({ _id: p._id, name: p.name, code: p.code })),
  }));
  ok(res, { members: items, invitations: pending.map((i) => ({ _id: i._id, email: i.email, name: i.name, role: i.role?.name, invitedBy: i.invitedBy?.name, expiresAt: i.expiresAt, createdAt: i.createdAt })) });
}

export async function getMember(req, res) {
  const u = await User.findById(assertObjectId(req.params.id)).populate('role').lean();
  if (!u) throw notFound('Team member');
  const projects = await Project.find({ $or: [{ manager: u._id }, { team: u._id }] }).select('name code status').lean();
  const activity = await AuditLog.find({ actor: u._id }).sort({ createdAt: -1 }).limit(20).lean();
  ok(res, { ...publicUser(u), lastActiveAt: u.lastActiveAt, phone: u.phone, licenseNumber: u.licenseNumber, projects, activity });
}

export async function inviteMember(req, res) {
  const { email, name, role, projects = [] } = req.body;
  if (await User.exists({ email })) throw new AppError(409, 'A team member with this email already exists', undefined, 'CONFLICT');
  const roleDoc = await Role.findById(role);
  if (!roleDoc) throw notFound('Role');
  if (roleDoc.key === 'owner') throw new AppError(400, 'The owner role cannot be assigned through invitations');
  if (roleDoc.permissions.includes('roles:manage') && !req.user.isOwner) throw new AppError(403, 'Only the owner can invite members with role-management access');
  await Invitation.updateMany({ email, status: 'pending' }, { $set: { status: 'revoked' } });
  const token = randomToken(32);
  const inv = await Invitation.create({ email, name, role, projects, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 72 * 3600_000), invitedBy: req.user._id });
  const link = `${env.erpBaseUrl}/accept-invite?token=${token}`;
  const mail = await sendEmail({
    to: email,
    subject: 'You are invited to the ACW — Ajay Construction Works ERP',
    text: `Hello${name ? ` ${name}` : ''},\n\n${req.user.name} has invited you to join the ACW ERP as ${roleDoc.name}.\nAccept the invitation within 72 hours:\n${link}\n`,
  });
  await audit(req, { action: 'team.invited', module: 'team', entityType: 'Invitation', entityId: inv._id, summary: `Invited ${email} as ${roleDoc.name}` });
  // The link is returned to the inviter so it can be shared manually when email is not configured.
  created(res, { _id: inv._id, email, role: roleDoc.name, expiresAt: inv.expiresAt, inviteLink: link, emailStatus: mail.status });
}

export async function revokeInvitation(req, res) {
  const inv = await Invitation.findById(assertObjectId(req.params.id));
  if (!inv || inv.status !== 'pending') throw notFound('Pending invitation');
  inv.status = 'revoked';
  await inv.save();
  await audit(req, { action: 'team.invitation_revoked', module: 'team', entityType: 'Invitation', entityId: inv._id, summary: `Revoked invitation for ${inv.email}` });
  ok(res, { revoked: true });
}

export async function updateMember(req, res) {
  const u = await User.findById(assertObjectId(req.params.id)).populate('role');
  if (!u) throw notFound('Team member');
  if (u.isOwner && !req.user.isOwner) throw new AppError(403, 'Only the owner can edit the owner account');
  const before = { name: u.name, role: u.role?.name, phone: u.phone, designation: u.designation };
  const { projects, role, ...rest } = req.body;
  Object.assign(u, rest);
  if (role && String(role) !== String(u.role?._id)) {
    if (u.isOwner) throw new AppError(400, 'The owner role cannot be changed');
    const r = await Role.findById(role);
    if (!r) throw notFound('Role');
    if (r.key === 'owner') throw new AppError(400, 'The owner role cannot be assigned');
    if (r.permissions.includes('roles:manage') && !req.user.isOwner) throw new AppError(403, 'Only the owner can grant role-management access');
    u.role = r._id; // effective immediately: permissions are resolved per request
  }
  await u.save();
  if (projects) {
    await Project.updateMany({ team: u._id, _id: { $nin: projects } }, { $pull: { team: u._id } });
    await Project.updateMany({ _id: { $in: projects } }, { $addToSet: { team: u._id } });
  }
  const after = await User.findById(u._id).populate('role');
  await audit(req, { action: 'team.member_updated', module: 'team', entityType: 'User', entityId: u._id, summary: `Updated ${u.name}`, changes: { before, after: { name: after.name, role: after.role?.name, phone: after.phone, designation: after.designation }, projects } });
  ok(res, publicUser(after));
}

export async function setMemberStatus(req, res) {
  const u = await User.findById(assertObjectId(req.params.id));
  if (!u) throw notFound('Team member');
  if (u.isOwner) throw new AppError(400, 'The owner account cannot be suspended');
  if (String(u._id) === String(req.user._id)) throw new AppError(400, 'You cannot change your own status');
  u.status = req.body.status;
  if (u.status === 'suspended') u.tokenVersion = (u.tokenVersion || 0) + 1;
  await u.save();
  if (u.status === 'suspended') await revokeAllSessions(u._id, { reason: 'suspended' });
  await audit(req, { action: u.status === 'suspended' ? 'team.member_suspended' : 'team.member_reactivated', module: 'team', entityType: 'User', entityId: u._id, summary: `${u.status === 'suspended' ? 'Suspended' : 'Reactivated'} ${u.name}` });
  ok(res, { _id: u._id, status: u.status });
}

export async function forceLogoutMember(req, res) {
  const u = await User.findById(assertObjectId(req.params.id));
  if (!u) throw notFound('Team member');
  if (u.isOwner && !req.user.isOwner) throw new AppError(403, 'Only the owner can sign out the owner');
  u.tokenVersion = (u.tokenVersion || 0) + 1;
  await u.save();
  const n = await revokeAllSessions(u._id, { reason: 'admin_revoked' });
  await audit(req, { action: 'team.sessions_revoked', module: 'team', entityType: 'User', entityId: u._id, summary: `Signed out ${u.name} from ${n} session(s)` });
  ok(res, { revoked: n });
}

export async function memberSessions(req, res) {
  const sessions = await Session.find({ user: assertObjectId(req.params.id), revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ lastUsedAt: -1 }).lean();
  ok(res, sessions.map((s) => ({ _id: s._id, userAgent: s.userAgent, ip: s.ip, createdAt: s.createdAt, lastUsedAt: s.lastUsedAt })));
}

// ---------------- Roles ----------------
export async function permissionCatalogue(_req, res) {
  ok(res, { modules: MODULES, special: SPECIAL_PERMISSIONS, actions: ACTIONS });
}

export async function listRoles(_req, res) {
  const roles = await Role.find().sort({ isSystem: -1, createdAt: 1 }).lean();
  const counts = await User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]);
  ok(res, roles.map((r) => ({ ...r, memberCount: counts.find((c) => String(c._id) === String(r._id))?.n || 0 })));
}

function cleanPermissions(perms) {
  const set = new Set(perms.filter((p) => ALL_PERMISSIONS.includes(p)));
  return [...set];
}

export async function createRole(req, res) {
  const key = `custom_${req.body.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)}_${Date.now().toString(36)}`;
  const role = await Role.create({ key, name: req.body.name, description: req.body.description, permissions: cleanPermissions(req.body.permissions), isSystem: false, createdBy: req.user._id });
  await audit(req, { action: 'roles.created', module: 'roles', entityType: 'Role', entityId: role._id, summary: `Created role ${role.name}`, changes: { permissions: role.permissions } });
  created(res, role);
}

export async function updateRole(req, res) {
  const role = await Role.findById(assertObjectId(req.params.id));
  if (!role) throw notFound('Role');
  if (role.key === 'owner') throw new AppError(400, 'The Owner role always has full access and cannot be edited');
  const before = [...role.permissions];
  role.name = req.body.name;
  role.description = req.body.description;
  role.permissions = cleanPermissions(req.body.permissions);
  await role.save();
  // Permissions are resolved from the role on every request, so changes apply immediately.
  const added = role.permissions.filter((p) => !before.includes(p));
  const removed = before.filter((p) => !role.permissions.includes(p));
  await audit(req, { action: 'roles.updated', module: 'roles', entityType: 'Role', entityId: role._id, summary: `Updated role ${role.name} (+${added.length} / −${removed.length})`, changes: { added, removed } });
  ok(res, role);
}

export async function deleteRole(req, res) {
  const role = await Role.findById(assertObjectId(req.params.id));
  if (!role) throw notFound('Role');
  if (role.isSystem) throw new AppError(400, 'System roles cannot be deleted');
  if (await User.exists({ role: role._id })) throw new AppError(409, 'Reassign members of this role before deleting it', undefined, 'CONFLICT');
  await role.deleteOne();
  await audit(req, { action: 'roles.deleted', module: 'roles', entityType: 'Role', entityId: role._id, summary: `Deleted role ${role.name}` });
  ok(res, { deleted: true });
}

// ---------------- My profile ----------------
export async function updateMyProfile(req, res) {
  const u = await User.findById(req.user._id).populate('role');
  const { notificationPrefs, ...rest } = req.body;
  Object.assign(u, rest);
  if (notificationPrefs) u.notificationPrefs = { ...(u.notificationPrefs?.toObject?.() || u.notificationPrefs || {}), ...notificationPrefs };
  await u.save();
  await audit(req, { action: 'profile.updated', module: 'team', entityType: 'User', entityId: u._id, summary: `${u.name} updated their profile` });
  ok(res, publicUser(u));
}

// ---------------- Audit logs ----------------
export async function listAuditLogs(req, res) {
  const filter = {
    ...dateRangeFilter('createdAt', req.query.from, req.query.to),
    ...searchFilter(req.query.q, ['summary', 'action', 'actorName']),
  };
  if (req.query.module) filter.module = String(req.query.module);
  if (req.query.actor) filter.actor = assertObjectId(req.query.actor, 'actor');
  if (req.query.entityId) filter.entityId = assertObjectId(req.query.entityId, 'entity');
  if (req.query.success === 'false') filter.success = false;
  if (req.query.format === 'csv') {
    const rows = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(10000).lean();
    return sendCsv(res, `acw-audit-log-${new Date().toISOString().slice(0, 10)}.csv`, rows, [
      { label: 'Timestamp', value: (r) => new Date(r.createdAt).toISOString() },
      { label: 'User', value: 'actorName' }, { label: 'Role', value: 'actorRole' }, { label: 'Module', value: 'module' },
      { label: 'Action', value: 'action' }, { label: 'Summary', value: 'summary' }, { label: 'IP', value: 'ip' },
      { label: 'Success', value: (r) => (r.success ? 'yes' : 'no') },
    ]);
  }
  const pg = parsePagination(req.query, { defaultLimit: 50, maxLimit: 200 });
  const { items, meta } = await paginate(AuditLog, filter, pg, { sort: { createdAt: -1 } });
  ok(res, items, meta);
}
