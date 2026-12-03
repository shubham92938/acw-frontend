import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { Session, User } from '../models/index.js';
import { AppError, forbidden } from '../utils/AppError.js';
import { hasPermission } from '../constants/permissions.js';

export const COOKIE_ACCESS = 'acw_at';
export const COOKIE_REFRESH = 'acw_rt';
export const COOKIE_CSRF = 'acw_csrf';

export const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');

export function signAccessToken(user, sessionId) {
  return jwt.sign(
    { sub: String(user._id), sid: String(sessionId), tv: user.tokenVersion || 0 },
    env.jwtAccessSecret,
    { expiresIn: `${env.accessTtlMinutes}m`, issuer: 'acw-erp', audience: 'acw-erp' },
  );
}

/** Authenticates the request using the HTTP-only access cookie. */
export async function authenticate(req, _res, next) {
  const token = req.cookies?.[COOKIE_ACCESS];
  if (!token) return next(new AppError(401, 'Authentication required', undefined, 'UNAUTHENTICATED'));
  let payload;
  try {
    payload = jwt.verify(token, env.jwtAccessSecret, { issuer: 'acw-erp', audience: 'acw-erp' });
  } catch (e) {
    return next(new AppError(401, e.name === 'TokenExpiredError' ? 'Session expired' : 'Invalid session', undefined, e.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'UNAUTHENTICATED'));
  }
  const [session, user] = await Promise.all([
    Session.findById(payload.sid).lean(),
    User.findById(payload.sub).populate('role').lean(),
  ]);
  if (!session || session.revokedAt || session.expiresAt < new Date() || String(session.user) !== String(payload.sub)) {
    return next(new AppError(401, 'Session has been signed out', undefined, 'SESSION_REVOKED'));
  }
  if (!user || user.status !== 'active') return next(new AppError(401, 'Account is not active', undefined, 'ACCOUNT_INACTIVE'));
  if ((user.tokenVersion || 0) !== payload.tv) return next(new AppError(401, 'Session invalidated', undefined, 'SESSION_REVOKED'));

  const permissions = user.isOwner ? ['*'] : (user.role?.permissions || []);
  req.user = { ...user, permissions, roleName: user.role?.name, roleKey: user.role?.key };
  req.sessionId = session._id;
  // lightweight activity tracking (at most once per minute)
  if (!user.lastActiveAt || Date.now() - new Date(user.lastActiveAt).getTime() > 60_000) {
    User.updateOne({ _id: user._id }, { $set: { lastActiveAt: new Date() } }).catch(() => {});
  }
  return next();
}

/** Requires one (or any of several) permissions. */
export const requirePermission = (...permissions) => (req, _res, next) => {
  if (!req.user) return next(new AppError(401, 'Authentication required', undefined, 'UNAUTHENTICATED'));
  if (permissions.some((p) => hasPermission(req.user, p))) return next();
  return next(forbidden(`Missing permission: ${permissions.join(' or ')}`));
};

export const requireOwner = (req, _res, next) => {
  if (req.user?.isOwner) return next();
  return next(forbidden('Only the owner can perform this action'));
};

/**
 * Double-submit CSRF protection for cookie-authenticated, state-changing
 * requests: the `acw_csrf` cookie value must be echoed in `X-CSRF-Token`.
 */
export function csrfProtection(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const cookie = req.cookies?.[COOKIE_CSRF];
  const header = req.get('x-csrf-token');
  if (!cookie || !header || cookie.length !== header.length || !crypto.timingSafeEqual(Buffer.from(cookie), Buffer.from(header))) {
    return next(new AppError(403, 'Invalid or missing CSRF token', undefined, 'CSRF_FAILED'));
  }
  return next();
}

export function cookieOptions({ httpOnly = true, maxAgeMs, path = '/' } = {}) {
  return {
    httpOnly,
    secure: env.cookieSecure,
    sameSite: 'lax',
    domain: env.cookieDomain,
    path,
    ...(maxAgeMs ? { maxAge: maxAgeMs } : {}),
  };
}
