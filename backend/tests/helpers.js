process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-secret-'.padEnd(64, 'x');

const { createShim } = await import('../src/dev/mongo-shim/server.js');
const { connectDatabase, disconnectDatabase } = await import('../src/config/db.js');
const { ensureBaseData } = await import('../src/services/bootstrap.js');
const { createApp } = await import('../src/app.js');
const { invalidateSettingsCache } = await import('../src/services/core.js');
const { hashPassword } = await import('../src/services/auth.js');
const models = await import('../src/models/index.js');
const supertest = (await import('supertest')).default;

export { models };
export const PASSWORD = 'Str0ngPassw0rd!';

let shim;
let app;

export async function setup() {
  const port = 28000 + Math.floor(Math.random() * 2000);
  shim = createShim({ port, quiet: true });
  await shim.start();
  await connectDatabase(shim.uri(`acw_test_${port}`));
  await ensureBaseData({ quiet: true });
  app = createApp();
  return app;
}

export async function teardown() {
  await disconnectDatabase();
  if (shim) await shim.stop();
}

export async function reset() {
  await shim.reset();
  invalidateSettingsCache();
  await ensureBaseData({ quiet: true });
}

export async function createUser({ email, roleKey = 'owner', name, isOwner } = {}) {
  const role = await models.Role.findOne({ key: roleKey });
  return models.User.create({
    name: name || `${roleKey} user`,
    email: email || `${roleKey}-${Math.random().toString(36).slice(2, 8)}@acw.test`,
    passwordHash: await hashPassword(PASSWORD),
    role: role._id,
    isOwner: isOwner ?? roleKey === 'owner',
  });
}

/** A supertest agent that keeps cookies and sends the CSRF header automatically. */
export async function agent() {
  const a = supertest.agent(app);
  const res = await a.get('/api/v1/auth/csrf');
  let csrf = res.body.data.csrfToken;
  const wrap = (method) => (url) => {
    const req = a[method](url).set('X-CSRF-Token', csrf);
    const origThen = req.then.bind(req);
    req.then = (resolve, reject) => origThen((r) => {
      const set = r.headers['set-cookie'] || [];
      const c = set.find((x) => x.startsWith('acw_csrf='));
      if (c) csrf = decodeURIComponent(c.split(';')[0].split('=')[1]);
      return resolve(r);
    }, reject);
    return req;
  };
  return {
    raw: a,
    get: (url) => a.get(url),
    post: wrap('post'),
    put: wrap('put'),
    patch: wrap('patch'),
    delete: wrap('delete'),
    get csrf() { return csrf; },
  };
}

export async function login(user) {
  const a = await agent();
  const res = await a.post('/api/v1/auth/login').send({ email: user.email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`login failed ${res.status} ${JSON.stringify(res.body)}`);
  return a;
}

export const request = () => supertest(app);
