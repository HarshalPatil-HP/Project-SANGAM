import { Router } from 'express';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { sessionToken, sessionAccountFilter, hashPassword } from '../services/identity.js';
export { sessionToken, sessionAccountFilter, hashPassword } from '../services/identity.js';

const deriveKey = promisify(scrypt);
const cookieName = 'hackadda_session';
const lifetime = 8 * 60 * 60 * 1000;
const digest = (token) => createHash('sha256').update(token).digest('hex');

function fail(status, code) {
  throw Object.assign(new Error('Authentication request failed'), { status, publicCode: code });
}

export function createAuthRouter(db, { origin, secure, ensureIndexes, deliverVerification, deliverReset, demoVerification = false }) {
  const router = Router();
  const accounts = db.collection('accounts');
  const sessions = db.collection('sessions');
  const attempts = db.collection('auth_attempts');
  const timingHash = hashPassword(randomBytes(32).toString('hex'));
  const cookie = { httpOnly: true, secure, sameSite: 'strict', path: '/' };
  const run = (handler) => (req, res, next) => Promise.resolve()
    .then(ensureIndexes).then(() => handler(req, res)).catch(next);

  router.use((req, _res, next) => {
    if (['POST', 'PATCH'].includes(req.method) && req.get('origin') !== origin) {
      return next(Object.assign(new Error('Origin denied'), { status: 403 }));
    }
    next();
  });

  function credentials(body) {
    const { email, password } = body ?? {};
    if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      || typeof password !== 'string' || !password || Buffer.byteLength(password) > 256) fail(400);
    return { email: email.trim().toLowerCase(), password };
  }

  async function throttle(req, res, action, limit) {
    const now = Date.now();
    const window = 60_000;
    const bucket = Math.floor(now / window);
    const counter = await attempts.findOneAndUpdate(
      { _id: digest(action + ':' + req.ip + ':' + bucket) },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * window) } },
      { upsert: true, returnDocument: 'after' },
    );
    if (counter.count > limit) {
      res.set('Retry-After', String(Math.ceil(((bucket + 1) * window - now) / 1000)));
      fail(429);
    }
  }

  router.post('/register', run(async (req, res) => {
    const { email, password } = credentials(req.body);
    const name = req.body.name?.trim?.();
    if (typeof name !== 'string' || !name || name.length > 80 || password.length < 12) fail(400);
    if (!deliverVerification && !demoVerification) fail(503, 'EMAIL_NOT_CONFIGURED');
    await throttle(req, res, 'register', 5);
    const token = randomBytes(32).toString('hex');
    const verificationHash = digest(token);
    const now = new Date();
    try {
      await accounts.updateOne(
        { email, emailVerified: false, 'verification.expiresAt': { $lte: now } },
        { $set: { email, name, emailVerified: false, passwordHash: await hashPassword(password),
          verification: { hash: verificationHash, expiresAt: new Date(+now + 30 * 60_000) } } },
        { upsert: true },
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      fail(409, 'EMAIL_ALREADY_EXISTS');
    }
    if (demoVerification) return res.status(202).json({ success: true, data: { token, email } });
    try {
      await deliverVerification({ email, token });
    } catch (error) {
      await accounts.updateOne({ email, 'verification.hash': verificationHash },
        { $set: { 'verification.expiresAt': now } });
      fail(503, error.publicCode || 'EMAIL_DELIVERY_FAILED');
    }
    res.status(202).json({ success: true });
  }));

  router.post('/verify', run(async (req, res) => {
    const token = req.body?.token;
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) fail(400);
    await throttle(req, res, 'verify', 10);
    const result = await accounts.updateOne({
      emailVerified: false, 'verification.hash': digest(token),
      'verification.expiresAt': { $gt: new Date() },
    }, { $set: { emailVerified: true }, $unset: { verification: '' } });
    if (!result.modifiedCount) fail(400);
    res.status(204).end();
  }));
  router.post('/resend-verification', run(async (req, res) => {
    const email = req.body?.email;
    if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fail(400);
    if (!demoVerification && !deliverVerification) fail(503, 'EMAIL_NOT_CONFIGURED');
    await throttle(req, res, 'resend', 5);
    const token = randomBytes(32).toString('hex');
    const account = await accounts.findOneAndUpdate({ email: email.trim().toLowerCase(), emailVerified: false },
      { $set: { verification: { hash: digest(token), expiresAt: new Date(Date.now() + 30 * 60_000) } } },
      { projection: { email: 1 } });
    if (account && demoVerification) return res.status(202).json({ success: true, data: { token } });
    if (account) {
      try { await deliverVerification({ email: account.email, token }); }
      catch (error) { fail(503, error.publicCode || 'EMAIL_DELIVERY_FAILED'); }
    }
    res.status(202).json({ success: true });
  }));

  router.post('/password-reset', run(async (req, res) => {
    const email = req.body?.email;
    if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fail(400);
    if (!deliverReset) fail(503, 'EMAIL_NOT_CONFIGURED');
    await throttle(req, res, 'reset', 5);
    const token = randomBytes(32).toString('hex');
    const hash = digest(token);
    const now = new Date();
    const account = await accounts.findOneAndUpdate({
      email: email.trim().toLowerCase(), emailVerified: true,
      isSuspended: { $ne: true }, hiddenByDeletion: { $ne: true },
      $or: [{ reset: { $exists: false } }, { 'reset.expiresAt': { $lte: now } }],
    }, { $set: { reset: { hash, expiresAt: new Date(+now + 30 * 60_000) } } },
    { projection: { email: 1 } });
    if (account) {
      try {
        await deliverReset({ email: account.email, token });
      } catch {
        await accounts.updateOne({ _id: account._id, 'reset.hash': hash }, { $unset: { reset: '' } });
      }
    }
    res.status(202).json({ success: true });
  }));

  router.post('/password-reset/confirm', run(async (req, res) => {
    const { token, password } = req.body ?? {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)
      || typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 256) fail(400);
    await throttle(req, res, 'reset-confirm', 10);
    const passwordHash = await hashPassword(password);
    const result = await accounts.updateOne({
      'reset.hash': digest(token), 'reset.expiresAt': { $gt: new Date() }, emailVerified: true,
      isSuspended: { $ne: true }, hiddenByDeletion: { $ne: true },
    }, { $set: { passwordHash, sessionsRevokedAt: new Date() }, $unset: { reset: '' } });
    if (!result.modifiedCount) fail(400);
    res.status(204).end();
  }));

  router.post('/login', run(async (req, res) => {
    const { email, password } = credentials(req.body);
    await throttle(req, res, 'login', 10);
    const issuedAt = new Date();
    const account = await accounts.findOne({ email });
    const [salt, expected] = (account?.passwordHash ?? await timingHash).split(':');
    const actual = await deriveKey(password, salt, 64);
    if (!account) fail(401, 'EMAIL_NOT_FOUND');
    if (!timingSafeEqual(actual, Buffer.from(expected, 'hex'))) fail(401, 'INCORRECT_PASSWORD');
    if (account.isSuspended || account.hiddenByDeletion) fail(401);
    if (!account.emailVerified) fail(401, 'EMAIL_NOT_VERIFIED');
    const token = randomBytes(32).toString('hex');
    const previous = sessionToken(req);
    if (previous) await sessions.deleteOne({ _id: digest(previous) });
    await sessions.insertOne({ _id: digest(token), accountId: account._id, issuedAt, expiresAt: new Date(+issuedAt + lifetime) });
    res.cookie(cookieName, token, { ...cookie, maxAge: lifetime });
    res.json({ success: true, data: { id: String(account._id), name: account.name } });
  }));

  async function activeAccount(req) {
    return sessionAccountFilter(sessions, req);
  }

  router.get('/session', run(async (req, res) => {
    const account = await accounts.findOne(await activeAccount(req), { projection: { name: 1 } });
    if (!account) fail(401);
    res.json({ success: true, data: { id: String(account._id), name: account.name } });
  }));

  const profileFields = { name: 80, college: 120, introduction: 1000, availability: 160, portfolioUrl: 2048, experience: 50 };
  const projection = { name: 1, college: 1, introduction: 1, availability: 1, skills: 1, interests: 1, portfolioUrl: 1, experience: 1 };
  function sendProfile(res, account) {
    if (!account) fail(401);
    const { _id, name, college = '', introduction = '', availability = '', skills = [] } = account;
    res.json({ success: true, data: { id: String(_id), name, college, introduction, availability, skills } });
  }

  router.get('/profile', run(async (req, res) => {
    sendProfile(res, await accounts.findOne(await activeAccount(req), { projection }));
  }));

  router.patch('/profile', run(async (req, res) => {
    const filter = await activeAccount(req);
    if (!req.body || Array.isArray(req.body) || typeof req.body !== 'object') fail(400);
    const updates = {};
    for (const [field, value] of Object.entries(req.body)) {
      if (field === 'skills' || field === 'interests') {
        if (!Array.isArray(value) || value.length > 20
          || value.some((skill) => typeof skill !== 'string' || !skill.trim() || skill.length > 50)) fail(400);
        updates[field] = [...new Set(value.map((skill) => skill.trim()))];
      } else {
        if (!Object.hasOwn(profileFields, field) || typeof value !== 'string'
          || value.length > profileFields[field] || (field === 'name' && !value.trim())) fail(400);
        updates[field] = value.trim();
        if (field === 'portfolioUrl' && value && !/^https:\/\//.test(value)) fail(400);
        if (field === 'experience' && !['Beginner-friendly', 'Intermediate', 'Advanced'].includes(value)) fail(400);
      }
    }
    if (!Object.keys(updates).length) fail(400);
    sendProfile(res, await accounts.findOneAndUpdate(filter, { $set: updates }, { projection, returnDocument: 'after' }));
  }));

  router.post('/logout', run(async (req, res) => {
    const token = sessionToken(req);
    if (token) await sessions.deleteOne({ _id: digest(token) });
    res.clearCookie(cookieName, cookie).status(204).end();
  }));
  return router;
}
