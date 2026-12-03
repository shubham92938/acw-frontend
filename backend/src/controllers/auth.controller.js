import { z } from 'zod';
import { env } from '../config/env.js';
import { Invitation, PasswordResetToken, Session, User, Role } from '../models/index.js';
import { COOKIE_REFRESH, sha256 } from '../middleware/auth.js';
import {
  LOCK_MINUTES, MAX_FAILED_ATTEMPTS, clearAuthCookies, dummyVerify, hashPassword, passwordPolicyError,
  publicUser, randomToken, revokeAllSessions, rotateSession, setCsrfCookie, startSession, verifyPassword,
} from '../services/auth.js';
import { audit, getSettings } from '../services/core.js';
import { sendEmail } from '../integrations/email.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/http.js';

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(200);
const password = z.string().min(1, 'Password is required').max(128);

export const schemas = {
  login: z.object({ email, password, remember: z.boolean().optional() }),
  forgot: z.object({ email }),
  reset: z.object({ token: z.string().min(20).max(200), password: z.string().max(128) }),
  change: z.object({ currentPassword: z.string().max(128).optional(), newPassword: z.string().max(128) }),
  acceptInvite: z.object({ token: z.string().min(20).max(200), name: z.string().trim().min(2).max(120), password: z.string().max(128), phone: z.string().trim().max(20).optional() }),
  google: z.object({ credential: z.string().min(20).max(5000) }),
};

const GENERIC_LOGIN_ERROR = 'Invalid email or password';

export async function csrf(_req, res) {
  const token = setCsrfCookie(res);
  ok(res, { csrfToken: token });
}

export async function login(req, res) {
  const { email: em, password: pw } = req.body;
  const user = await User.findOne({ email: em }).select('+passwordHash +failedLoginAttempts +lockUntil').populate('role');
  if (!user || !user.passwordHash) {
    await dummyVerify(pw);
    await audit(req, { action: 'auth.login_failed', module: 'auth', summary: `Failed login for ${em}`, success: false });
    throw new AppError(401, GENERIC_LOGIN_ERROR, undefined, 'INVALID_CREDENTIALS');
  }
  if (user.lockUntil && user.lockUntil > new Date()) {
    const mins = Math.ceil((user.lockUntil - Date.now()) / 60000);
    throw new AppError(423, `Account temporarily locked after repeated failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`, undefined, 'ACCOUNT_LOCKED');
  }
  const valid = await verifyPassword(user.passwordHash, pw);
  if (!valid) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_MINUTES * 60_000);
      user.failedLoginAttempts = 0;
      await user.save();
      await audit(req, { action: 'auth.account_locked', module: 'auth', entityType: 'User', entityId: user._id, summary: `Account locked: ${em}`, success: false, actor: user });
      throw new AppError(423, `Account temporarily locked after repeated failed attempts. Try again in ${LOCK_MINUTES} minutes.`, undefined, 'ACCOUNT_LOCKED');
    }
    await user.save();
    await audit(req, { action: 'auth.login_failed', module: 'auth', entityType: 'User', entityId: user._id, summary: `Failed login for ${em}`, success: false, actor: user });
    throw new AppError(401, GENERIC_LOGIN_ERROR, undefined, 'INVALID_CREDENTIALS');
  }
  if (user.status !== 'active') throw new AppError(403, 'This account is suspended. Contact the administrator.', undefined, 'ACCOUNT_INACTIVE');

  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();
  await startSession(res, req, user);
  await audit(req, { action: 'auth.login', module: 'auth', entityType: 'User', entityId: user._id, summary: `${user.name} signed in`, actor: { ...user.toObject(), roleName: user.role?.name } });
  ok(res, { user: publicUser(user) });
}

/** Owner sign-in with Google (only when GOOGLE_CLIENT_ID is configured). */
export async function googleLogin(req, res) {
  if (!env.googleClientId) throw new AppError(503, 'Google sign-in is not configured', undefined, 'NOT_CONFIGURED');
  const { OAuth2Client } = await import('google-auth-library');
  const client = new OAuth2Client(env.googleClientId);
  let payload;
  try {
    const ticket = await client.verifyIdToken({ idToken: req.body.credential, audience: env.googleClientId });
    payload = ticket.getPayload();
  } catch {
    throw new AppError(401, 'Google sign-in could not be verified', undefined, 'INVALID_CREDENTIALS');
  }
  if (!payload?.email_verified) throw new AppError(401, 'Google account email is not verified', undefined, 'INVALID_CREDENTIALS');
  const settings = await getSettings();
  const ownerEmail = (settings.security?.ownerGoogleEmail || '').toLowerCase();
  const user = await User.findOne({ email: payload.email.toLowerCase(), isOwner: true }).populate('role');
  if (!user || (ownerEmail && ownerEmail !== payload.email.toLowerCase())) {
    await audit(req, { action: 'auth.google_rejected', module: 'auth', summary: `Google sign-in rejected for ${payload.email}`, success: false });
    throw new AppError(403, 'Google sign-in is reserved for the owner account. Team members sign in with their invited credentials.', undefined, 'FORBIDDEN');
  }
  if (user.status !== 'active') throw new AppError(403, 'Account is not active', undefined, 'ACCOUNT_INACTIVE');
  user.googleLinked = true;
  user.lastLoginAt = new Date();
  await user.save();
  await startSession(res, req, user);
  await audit(req, { action: 'auth.login_google', module: 'auth', entityType: 'User', entityId: user._id, summary: `${user.name} signed in with Google`, actor: user });
  ok(res, { user: publicUser(user) });
}

export async function refresh(req, res) {
  try {
    const { user } = await rotateSession(req, res);
    const populated = await User.findById(user._id).populate('role');
    ok(res, { user: publicUser(populated) });
  } catch (e) {
    clearAuthCookies(res);
    throw e;
  }
}

export async function logout(req, res) {
  const presented = req.cookies?.[COOKIE_REFRESH];
  if (presented) await Session.updateOne({ tokenHash: sha256(presented), revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: 'logout' } });
  if (req.user) {
    await Session.updateOne({ _id: req.sessionId, revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: 'logout' } });
    await audit(req, { action: 'auth.logout', module: 'auth', entityType: 'User', entityId: req.user._id, summary: `${req.user.name} signed out` });
  }
  clearAuthCookies(res);
  ok(res, { loggedOut: true });
}

export async function me(req, res) {
  const user = await User.findById(req.user._id).populate('role');
  const settings = await getSettings();
  ok(res, {
    user: publicUser(user),
    company: { displayName: settings.company?.displayName, shortName: settings.company?.shortName, tagline: settings.company?.tagline },
  });
}

export async function forgotPassword(req, res) {
  const user = await User.findOne({ email: req.body.email, status: 'active' });
  if (user) {
    await PasswordResetToken.updateMany({ user: user._id, usedAt: null }, { $set: { usedAt: new Date() } });
    const token = randomToken(32);
    await PasswordResetToken.create({ user: user._id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 60_000), requestedIp: req.ip });
    const link = `${env.erpBaseUrl}/reset-password?token=${token}`;
    await sendEmail({
      to: user.email,
      subject: 'Reset your ACW ERP password',
      text: `Hello ${user.name},\n\nA password reset was requested for your ACW — Ajay Construction Works ERP account.\nOpen this link within 30 minutes to choose a new password:\n${link}\n\nIf you did not request this, you can ignore this email.`,
    });
    await audit(req, { action: 'auth.password_reset_requested', module: 'auth', entityType: 'User', entityId: user._id, summary: `Password reset requested for ${user.email}`, actor: user });
  }
  // Identical response whether or not the account exists (no user enumeration)
  ok(res, { message: 'If an account exists for this email, a reset link has been sent.' });
}

export async function resetPassword(req, res) {
  const policy = passwordPolicyError(req.body.password);
  if (policy) throw new AppError(422, policy, undefined, 'VALIDATION_ERROR');
  const record = await PasswordResetToken.findOne({ tokenHash: sha256(req.body.token) });
  if (!record || record.usedAt || record.expiresAt < new Date()) throw new AppError(400, 'This reset link is invalid or has expired. Request a new one.', undefined, 'INVALID_TOKEN');
  const user = await User.findById(record.user);
  if (!user || user.status !== 'active') throw new AppError(400, 'This reset link is invalid or has expired.', undefined, 'INVALID_TOKEN');
  user.passwordHash = await hashPassword(req.body.password);
  user.passwordChangedAt = new Date();
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  await user.save();
  record.usedAt = new Date();
  await record.save();
  await revokeAllSessions(user._id, { reason: 'password_reset' });
  await audit(req, { action: 'auth.password_reset', module: 'auth', entityType: 'User', entityId: user._id, summary: `Password reset completed for ${user.email}`, actor: user });
  ok(res, { message: 'Password updated. You can now sign in.' });
}

export async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select('+passwordHash').populate('role');
  if (user.passwordHash) {
    if (!req.body.currentPassword || !(await verifyPassword(user.passwordHash, req.body.currentPassword))) {
      throw new AppError(400, 'Current password is incorrect', undefined, 'INVALID_CREDENTIALS');
    }
  }
  const policy = passwordPolicyError(req.body.newPassword);
  if (policy) throw new AppError(422, policy, undefined, 'VALIDATION_ERROR');
  user.passwordHash = await hashPassword(req.body.newPassword);
  user.passwordChangedAt = new Date();
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  await revokeAllSessions(user._id, { reason: 'password_changed' });
  await startSession(res, req, user);
  await audit(req, { action: 'auth.password_changed', module: 'auth', entityType: 'User', entityId: user._id, summary: `${user.name} changed their password` });
  ok(res, { message: 'Password changed. Other devices have been signed out.' });
}

export async function listSessions(req, res) {
  const sessions = await Session.find({ user: req.user._id, revokedAt: null, expiresAt: { $gt: new Date() } }).sort({ lastUsedAt: -1 }).lean();
  // Map the current access session through rotation chain: the current session id is req.sessionId
  ok(res, sessions.map((s) => ({
    _id: s._id, userAgent: s.userAgent, ip: s.ip, createdAt: s.createdAt, lastUsedAt: s.lastUsedAt, expiresAt: s.expiresAt,
    current: String(s._id) === String(req.sessionId),
  })));
}

export async function revokeSession(req, res) {
  const s = await Session.findOne({ _id: req.params.id, user: req.user._id });
  if (!s) throw new AppError(404, 'Session not found', undefined, 'NOT_FOUND');
  s.revokedAt = new Date();
  s.revokedReason = 'user_revoked';
  await s.save();
  await audit(req, { action: 'auth.session_revoked', module: 'auth', entityType: 'Session', entityId: s._id, summary: 'Revoked a session' });
  ok(res, { revoked: true });
}

export async function revokeOtherSessions(req, res) {
  const n = await revokeAllSessions(req.user._id, { exceptSessionId: req.sessionId, reason: 'user_revoked_others' });
  await audit(req, { action: 'auth.sessions_revoked', module: 'auth', summary: `Signed out ${n} other session(s)` });
  ok(res, { revoked: n });
}

export async function getInvitation(req, res) {
  const inv = await Invitation.findOne({ tokenHash: sha256(String(req.params.token || '')) }).populate('role', 'name').populate('invitedBy', 'name');
  if (!inv || inv.status !== 'pending' || inv.expiresAt < new Date()) throw new AppError(400, 'This invitation link is invalid or has expired. Ask the administrator for a new invitation.', undefined, 'INVALID_TOKEN');
  ok(res, { email: inv.email, name: inv.name, role: inv.role?.name, invitedBy: inv.invitedBy?.name, expiresAt: inv.expiresAt });
}

export async function acceptInvitation(req, res) {
  const policy = passwordPolicyError(req.body.password);
  if (policy) throw new AppError(422, policy, undefined, 'VALIDATION_ERROR');
  const inv = await Invitation.findOne({ tokenHash: sha256(req.body.token) });
  if (!inv || inv.status !== 'pending' || inv.expiresAt < new Date()) throw new AppError(400, 'This invitation link is invalid or has expired.', undefined, 'INVALID_TOKEN');
  if (await User.exists({ email: inv.email })) throw new AppError(409, 'An account with this email already exists. Please sign in.', undefined, 'CONFLICT');
  const role = await Role.findById(inv.role);
  if (!role) throw new AppError(400, 'The invited role no longer exists. Ask the administrator for a new invitation.');
  const user = await User.create({
    name: req.body.name, email: inv.email, phone: req.body.phone, role: role._id, status: 'active',
    passwordHash: await hashPassword(req.body.password), passwordChangedAt: new Date(), lastLoginAt: new Date(),
  });
  if (inv.projects?.length) {
    const { Project } = await import('../models/index.js');
    await Project.updateMany({ _id: { $in: inv.projects } }, { $addToSet: { team: user._id } });
  }
  inv.status = 'accepted';
  inv.acceptedAt = new Date();
  inv.acceptedUser = user._id;
  await inv.save();
  const populated = await User.findById(user._id).populate('role');
  await startSession(res, req, populated);
  await audit(req, { action: 'team.invitation_accepted', module: 'team', entityType: 'User', entityId: user._id, summary: `${user.name} accepted the invitation as ${role.name}`, actor: populated });
  ok(res, { user: publicUser(populated) }, undefined, 201);
}

export async function authConfig(_req, res) {
  ok(res, { googleEnabled: Boolean(env.googleClientId), googleClientId: env.googleClientId || null });
}
