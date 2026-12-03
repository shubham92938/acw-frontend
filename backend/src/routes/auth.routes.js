import { Router } from 'express';
import * as c from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authLimiter, validate } from '../middleware/common.js';

const r = Router();

r.get('/csrf', c.csrf);
r.get('/config', c.authConfig);
r.post('/login', authLimiter, validate(c.schemas.login), c.login);
r.post('/google', authLimiter, validate(c.schemas.google), c.googleLogin);
r.post('/refresh', authLimiter, c.refresh);
r.post('/logout', async (req, res, next) => {
  // logout works with or without a valid access token
  authenticate(req, res, () => next());
}, c.logout);
r.post('/forgot-password', authLimiter, validate(c.schemas.forgot), c.forgotPassword);
r.post('/reset-password', authLimiter, validate(c.schemas.reset), c.resetPassword);
r.get('/invitations/:token', authLimiter, c.getInvitation);
r.post('/invitations/accept', authLimiter, validate(c.schemas.acceptInvite), c.acceptInvitation);

r.get('/me', authenticate, c.me);
r.post('/change-password', authenticate, validate(c.schemas.change), c.changePassword);
r.get('/sessions', authenticate, c.listSessions);
r.delete('/sessions/:id', authenticate, c.revokeSession);
r.post('/sessions/revoke-others', authenticate, c.revokeOtherSessions);

export default r;
