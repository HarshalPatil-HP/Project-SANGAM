import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../../src/app.js';
import { createEventRepository } from '../../src/repositories/events.js';
import { createAuthRouter, hashPassword } from '../../src/routes/auth.js';
import { createHash } from 'node:crypto';

test('password reset consumes its token and invalidates an older session', async (t) => {
  const account = { _id: 'member', email: 'member@example.com', name: 'Asha', emailVerified: true,
    passwordHash: await hashPassword('original-password') };
  let reset;
  let delivered;
  const cookieToken = 'a'.repeat(64);
  const activeSession = { accountId: 'member', issuedAt: new Date(Date.now() - 1000) };
  const accounts = {
    async findOneAndUpdate(filter, update) {
      if (filter.email !== account.email || reset) return null;
      reset = update.$set.reset;
      return account;
    },
    async updateOne(filter, update) {
      if (!reset || filter['reset.hash'] !== reset.hash || reset.expiresAt <= filter['reset.expiresAt'].$gt) {
        return { modifiedCount: 0 };
      }
      Object.assign(account, update.$set);
      reset = undefined;
      return { modifiedCount: 1 };
    },
    async findOne(filter) {
      const cutoff = filter.$or[1].sessionsRevokedAt.$lt;
      return account.sessionsRevokedAt >= cutoff ? null : account;
    },
  };
  const collections = { accounts, sessions: { findOne: async () => activeSession },
    auth_attempts: { findOneAndUpdate: async () => ({ count: 1 }) } };
  const origin = 'https://hackadda.example';
  const auth = createAuthRouter({ collection: (name) => collections[name] }, {
    origin, secure: true, deliverReset: async (message) => { delivered = message; },
  });
  const server = createApp({ auth }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1/auth';
  const headers = { origin, 'content-type': 'application/json', cookie: 'hackadda_session=' + cookieToken };
  const post = (path, body) => fetch(url + path, { method: 'POST', headers, body: JSON.stringify(body) });
  assert.equal((await fetch(url + '/session', { headers })).status, 200);
  assert.equal((await post('/password-reset', { email: account.email })).status, 202);
  assert.equal(reset.hash, createHash('sha256').update(delivered.token).digest('hex'));
  const confirmation = { token: delivered.token, password: 'replacement-password' };
  const originalHash = account.passwordHash;
  assert.equal((await post('/password-reset/confirm', confirmation)).status, 204);
  assert.notEqual(account.passwordHash, originalHash);
  assert.equal((await post('/password-reset/confirm', confirmation)).status, 400);
  assert.equal((await fetch(url + '/session', { headers })).status, 401);
});

test('registration sends a token but stores only its digest and consumes it once', async (t) => {
  let account;
  let delivered;
  const accounts = { async updateOne(filter, update) {
    if (filter.email) {
      if (account) throw Object.assign(new Error('duplicate'), { code: 11000 });
      account = { ...update.$set };
      return { modifiedCount: 1 };
    }
    if (account.emailVerified || account.verification.hash !== filter['verification.hash']
      || account.verification.expiresAt <= filter['verification.expiresAt'].$gt) return { modifiedCount: 0 };
    account.emailVerified = true;
    delete account.verification;
    return { modifiedCount: 1 };
  } };
  const origin = 'https://hackadda.example';
  const auth = createAuthRouter({ collection: (name) => name === 'accounts' ? accounts
    : { findOneAndUpdate: async () => ({ count: 1 }) } },
  { origin, secure: true, deliverVerification: async (message) => { delivered = message; } });
  const server = createApp({ auth }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1/auth';
  const post = (path, body) => fetch(url + path, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const registration = await post('/register', { name: 'Asha', email: 'Asha@example.com', password: 'long-test-password' });
  assert.equal(registration.status, 202);
  assert.deepEqual(await registration.json(), { success: true });
  assert.equal(delivered.email, 'asha@example.com');
  const duplicate = await post('/register', { name: 'Asha', email: 'ASHA@example.com', password: 'long-test-password' });
  assert.equal(duplicate.status, 409);
  assert.equal((await duplicate.json()).code, 'EMAIL_ALREADY_EXISTS');
  assert.equal(account.verification.hash, createHash('sha256').update(delivered.token).digest('hex'));
  assert.equal((await post('/verify', { token: delivered.token })).status, 204);
  assert.equal((await post('/verify', { token: delivered.token })).status, 400);
});

test('login cookie permits own-profile edits and logout revokes it', async (t) => {
  const account = { _id: 'member', name: 'Asha', emailVerified: true, passwordHash: await hashPassword('test-password') };
  let saved;
  const collections = {
    accounts: {
      findOne: async (filter) => filter.email && filter.email !== 'member@example.com' ? null : account,
      findOneAndUpdate: async (filter, update) => {
        assert.equal(filter._id, 'member');
        return { ...account, ...update.$set };
      },
    },
    sessions: {
      insertOne: async (session) => { saved = session; },
      findOne: async (filter) => saved?._id === filter._id ? saved : null,
      deleteOne: async () => { saved = undefined; },
    },
    auth_attempts: { findOneAndUpdate: async () => ({ count: 1 }) },
  };
  const origin = 'https://hackadda.example';
  const auth = createAuthRouter({ collection: (name) => collections[name] }, { origin, secure: true });
  const server = createApp({ auth }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1/auth';
  const headers = { origin, 'content-type': 'application/json' };
  const tryLogin = (email, password) => fetch(url + '/login', {
    method: 'POST', headers, body: JSON.stringify({ email, password }),
  });
  assert.equal((await (await tryLogin('missing@example.com', 'test-password')).json()).code, 'EMAIL_NOT_FOUND');
  assert.equal((await (await tryLogin('member@example.com', 'wrong-password')).json()).code, 'INCORRECT_PASSWORD');
  account.emailVerified = false;
  assert.equal((await (await tryLogin('member@example.com', 'test-password')).json()).code, 'EMAIL_NOT_VERIFIED');
  account.emailVerified = true;
  const login = await fetch(url + '/login', {
    method: 'POST', headers, body: JSON.stringify({ email: 'member@example.com', password: 'test-password' }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly; Secure; SameSite=Strict/);
  headers.cookie = cookie.split(';')[0];
  assert.equal((await fetch(url + '/profile')).status, 401);
  const edit = (data) => fetch(url + '/profile', { method: 'PATCH', headers, body: JSON.stringify(data) });
  assert.equal((await edit({ role: 'operator' })).status, 400);
  const result = await edit({ skills: [' React ', 'React'] });
  assert.equal(result.status, 200);
  assert.deepEqual((await result.json()).data, {
    id: 'member', name: 'Asha', college: '', introduction: '', availability: '', skills: ['React'],
  });
  assert.equal((await fetch(url + '/logout', { method: 'POST', headers })).status, 204);
  assert.equal((await fetch(url + '/profile', { headers })).status, 401);
});

test('catalogue restricts visibility, escapes search, and rejects ambiguous queries', async (t) => {
  let query;
  const events = createEventRepository({ collection: () => ({
    find(filter, options) {
      query = { filter, options };
      return { sort: () => ({ skip: () => ({ limit: () => ({
        toArray: async () => [{ id: 'first' }, { id: 'second' }],
      }) }) }) };
    },
    async findOne(filter) {
      assert.equal(filter.id, 'hidden');
      assert.ok(!filter.status.$in.includes('hidden'));
      return null;
    },
  }) });
  const server = createApp({ events }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1/events';
  const response = await fetch(base + '?q=.*&limit=1');
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, { items: [{ id: 'first' }], page: 1, limit: 1, hasNext: true });
  assert.equal(query.filter.$or[0].title.$regex, '\\.\\*');
  assert.ok(!query.filter.status.$in.includes('draft'));
  assert.equal(query.options.projection.hostOrgId, undefined);
  assert.equal((await fetch(base + '?q=a&q=b')).status, 400);
  assert.equal((await fetch(base + '/hidden')).status, 404);
});

test('HTTP health endpoints distinguish liveness, readiness and dependency failure', async (t) => {
  let available = true;
  const app = createApp({ checkDatabase: async () => {
    if (!available) throw new Error('private connection data');
  } });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  assert.equal((await fetch(base + '/health/ready')).status, 200);
  available = false;
  assert.equal((await fetch(base + '/health/live')).status, 200);
  const response = await fetch(base + '/health/ready');
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    success: false, code: 'NOT_READY', message: 'Database unavailable', errors: [],
  });
  assert.equal((await fetch(base + '/unknown')).status, 404);
});
