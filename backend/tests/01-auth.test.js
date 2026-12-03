import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, reset, createUser, agent, login, models, PASSWORD, request } from './helpers.js';

before(setup);
after(teardown);

describe('Authentication', () => {
  test('rejects state-changing requests without CSRF token', async () => {
    await reset();
    const res = await request().post('/api/v1/auth/login').send({ email: 'x@y.z', password: 'nope' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'CSRF_FAILED');
  });

  test('login sets HTTP-only cookies and /me works; tokens never in body', async () => {
    const owner = await createUser({ email: 'owner@acw.test' });
    const a = await agent();
    const res = await a.post('/api/v1/auth/login').send({ email: owner.email, password: PASSWORD });
    assert.equal(res.status, 200);
    const cookies = res.headers['set-cookie'].join(';');
    assert.match(cookies, /acw_at=.*HttpOnly/);
    assert.match(cookies, /acw_rt=.*HttpOnly/);
    assert.equal(JSON.stringify(res.body).includes('acw_at'), false);
    assert.deepEqual(res.body.data.user.permissions, ['*']);
    const me = await a.get('/api/v1/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.data.user.email, 'owner@acw.test');
    assert.equal(me.body.data.user.passwordHash, undefined);
  });

  test('wrong password gives generic error and locks after 5 attempts', async () => {
    const u = await createUser({ email: 'lock@acw.test', roleKey: 'accountant' });
    const a = await agent();
    for (let i = 0; i < 4; i++) {
      const r = await a.post('/api/v1/auth/login').send({ email: u.email, password: 'wrong-password-1' });
      assert.equal(r.status, 401);
      assert.equal(r.body.error.message, 'Invalid email or password');
    }
    const fifth = await a.post('/api/v1/auth/login').send({ email: u.email, password: 'wrong-password-1' });
    assert.equal(fifth.status, 423);
    const correct = await a.post('/api/v1/auth/login').send({ email: u.email, password: PASSWORD });
    assert.equal(correct.status, 423, 'locked account rejects correct password');
    const unknown = await a.post('/api/v1/auth/login').send({ email: 'nobody@acw.test', password: 'x' });
    assert.equal(unknown.status, 401);
    assert.equal(unknown.body.error.message, 'Invalid email or password');
  });

  test('refresh rotates token; reusing old refresh token revokes all sessions', async () => {
    const u = await createUser({ email: 'rot@acw.test' });
    const a = await agent();
    const lr = await a.post('/api/v1/auth/login').send({ email: u.email, password: PASSWORD });
    assert.equal((await models.Session.find({ user: u._id }).lean()).length, 1);
    const oldValue = lr.headers['set-cookie'].find((c) => c.startsWith('acw_rt=')).split(';')[0].split('=')[1];
    const r1 = await a.post('/api/v1/auth/refresh');
    assert.equal(r1.status, 200);
    // replay old token from a fresh agent
    const replay = await request().post('/api/v1/auth/refresh').set('X-CSRF-Token', 'abc').set('Cookie', `acw_rt=${oldValue}; acw_csrf=abc`);
    assert.equal(replay.status, 401);
    const active = await models.Session.countDocuments({ user: u._id, revokedAt: null });
    assert.equal(active, 0, 'all sessions revoked on reuse');
    const me = await a.get('/api/v1/auth/me');
    assert.equal(me.status, 401);
  });

  test('logout revokes session', async () => {
    const u = await createUser({ email: 'out@acw.test' });
    const a = await login(u);
    assert.equal((await a.post('/api/v1/auth/logout')).status, 200);
    assert.equal((await a.get('/api/v1/auth/me')).status, 401);
  });

  test('password reset flow (no enumeration, single use, revokes sessions)', async () => {
    const u = await createUser({ email: 'reset@acw.test' });
    const s = await login(u);
    const a = await agent();
    const r1 = await a.post('/api/v1/auth/forgot-password').send({ email: 'reset@acw.test' });
    const r2 = await a.post('/api/v1/auth/forgot-password').send({ email: 'missing@acw.test' });
    assert.equal(r1.status, 200);
    assert.deepEqual(r1.body, r2.body);
    // generate a known token directly
    const crypto = await import('node:crypto');
    const token = crypto.randomBytes(32).toString('base64url');
    await models.PasswordResetToken.create({ user: u._id, tokenHash: crypto.createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 60000) });
    const weak = await a.post('/api/v1/auth/reset-password').send({ token, password: 'short' });
    assert.equal(weak.status, 422);
    const ok = await a.post('/api/v1/auth/reset-password').send({ token, password: 'NewPassw0rd2026' });
    assert.equal(ok.status, 200);
    const again = await a.post('/api/v1/auth/reset-password').send({ token, password: 'NewPassw0rd2027' });
    assert.equal(again.status, 400);
    assert.equal((await s.get('/api/v1/auth/me')).status, 401, 'old session revoked');
    const relog = await a.post('/api/v1/auth/login').send({ email: u.email, password: 'NewPassw0rd2026' });
    assert.equal(relog.status, 200);
  });

  test('invitation acceptance creates member with role and session', async () => {
    const owner = await createUser({ email: 'inv-owner@acw.test' });
    const o = await login(owner);
    const role = await models.Role.findOne({ key: 'site_supervisor' });
    const inv = await o.post('/api/v1/team/invitations').send({ email: 'sup@acw.test', name: 'Site Sup', role: String(role._id) });
    assert.equal(inv.status, 201);
    const token = new URL(inv.body.data.inviteLink).searchParams.get('token');
    const a = await agent();
    const info = await a.get(`/api/v1/auth/invitations/${token}`);
    assert.equal(info.status, 200);
    assert.equal(info.body.data.role, 'Site Supervisor');
    const acc = await a.post('/api/v1/auth/invitations/accept').send({ token, name: 'Ramesh Supervisor', password: 'SupervisorPass1' });
    assert.equal(acc.status, 201);
    assert.equal(acc.body.data.user.role.key, 'site_supervisor');
    const reuse = await a.post('/api/v1/auth/invitations/accept').send({ token, name: 'Xy', password: 'SupervisorPass1' });
    assert.equal(reuse.status, 400);
  });

  test('audit log records login events and is append-only', async () => {
    const n = await models.AuditLog.countDocuments({ action: 'auth.login' });
    assert.ok(n >= 3);
    await assert.rejects(() => models.AuditLog.updateOne({}, { $set: { summary: 'tampered' } }));
  });
});
