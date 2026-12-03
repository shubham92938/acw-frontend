import crypto from 'node:crypto';
import argon2 from 'argon2';
import { env } from '../config/env.js';
import { Session, User } from '../models/index.js';
import { COOKIE_ACCESS, COOKIE_CSRF, COOKIE_REFRESH, cookieOptions, sha256, signAccessToken } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;

const ARGON_OPTS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };
export const hashPassword = (pw) => argon2.hash(pw, ARGON_OPTS);
export const verifyPassword = async (hash, pw) => {
  try { return await argon2.verify(hash, pw); } catch { return false; }
};
// Used to equalise timing when the user does not exist
let dummyHash;
export async function dummyVerify(pw) {
  dummyHash ||= await hashPassword('acw-timing-equaliser-password');
  await verifyPassword(dummyHash, pw);
}

export function passwordPolicyError(pw) {
  if (typeof pw !== 'string' || pw.length < 10) return 'Password must be at least 10 characters';
  if (pw.length > 128) return 'Password must be at most 128 characters';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must contain letters and numbers';
  return null;
}

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

export function setCsrfCookie(res) {
  const token = randomToken(24);
  res.cookie(COOKIE_CSRF, token, cookieOptions({ httpOnly: false }));
  return token;
}

/** Creates a session + refresh token and sets the auth cookies. */
export async function startSession(res, req, user) {
  const refresh = randomToken(48);
  const session = await Session.create({
    user: user._id,
    tokenHash: sha256(refresh),
    expiresAt: new Date(Date.now() + env.refreshTtlDays * 86400_000),
    userAgent: req.get('user-agent')?.slice(0, 300),
    ip: req.ip,
    lastUsedAt: new Date(),
  });
  issueCookies(res, user, session, refresh);
  return session;
}

export function issueCookies(res, user, session, refresh) {
  res.cookie(COOKIE_ACCESS, signAccessToken(user, session._id), cookieOptions({ maxAgeMs: env.accessTtlMinutes * 60_000 }));
  res.cookie(COOKIE_REFRESH, refresh, cookieOptions({ maxAgeMs: env.refreshTtlDays * 86400_000, path: '/api/v1/auth' }));
  setCsrfCookie(res);
}

export function clearAuthCookies(res) {
  res.clearCookie(COOKIE_ACCESS, cookieOptions());
  res.clearCookie(COOKIE_REFRESH, cookieOptions({ path: '/api/v1/auth' }));
}

/**
 * Rotates a refresh token. If a token that was already rotated/revoked is
 * presented again (possible theft), every session of that user is revoked.
 */
export async function rotateSession(req, res) {
  const presented = req.cookies?.[COOKIE_REFRESH];
  if (!presented) throw new AppError(401, 'No refresh token', undefined, 'UNAUTHENTICATED');
  const session = await Session.findOne({ tokenHash: sha256(presented) });
  if (!session) throw new AppError(401, 'Invalid refresh token', undefined, 'UNAUTHENTICATED');
  if (session.revokedAt) {
    if (session.revokedReason === 'rotated') {
      await Session.updateMany({ user: session.user, revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: 'reuse_detected' } });
    }
    throw new AppError(401, 'Session has been signed out', undefined, 'SESSION_REVOKED');
  }
  if (session.expiresAt < new Date()) throw new AppError(401, 'Session expired', undefined, 'SESSION_EXPIRED');
  const user = await User.findById(session.user);
  if (!user || user.status !== 'active') throw new AppError(401, 'Account is not active', undefined, 'ACCOUNT_INACTIVE');

  const refresh = randomToken(48);
  const next = await Session.create({
    user: user._id,
    tokenHash: sha256(refresh),
    expiresAt: session.expiresAt, // absolute lifetime is preserved
    userAgent: req.get('user-agent')?.slice(0, 300) || session.userAgent,
    ip: req.ip,
    lastUsedAt: new Date(),
    rotatedFrom: session._id,
  });
  session.revokedAt = new Date();
  session.revokedReason = 'rotated';
  await session.save();
  issueCookies(res, user, next, refresh);
  return { user, session: next };
}

export async function revokeAllSessions(userId, { exceptSessionId, reason = 'revoked' } = {}) {
  const filter = { user: userId, revokedAt: null };
  if (exceptSessionId) filter._id = { $ne: exceptSessionId };
  const r = await Session.updateMany(filter, { $set: { revokedAt: new Date(), revokedReason: reason } });
  return r.modifiedCount ?? 0;
}

export function publicUser(user) {
  const u = user.toObject ? user.toObject() : user;
  return {
    _id: u._id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    designation: u.designation,
    isOwner: Boolean(u.isOwner),
    googleLinked: Boolean(u.googleLinked),
    status: u.status,
    role: u.role ? { _id: u.role._id, key: u.role.key, name: u.role.name } : null,
    permissions: u.isOwner ? ['*'] : (u.role?.permissions || u.permissions || []),
    lastLoginAt: u.lastLoginAt,
    notificationPrefs: u.notificationPrefs,
    createdAt: u.createdAt,
  };
}
