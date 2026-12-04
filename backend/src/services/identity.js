import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const deriveKey = promisify(scrypt);
const digest = (token) => createHash('sha256').update(token).digest('hex');
function fail(status) { throw Object.assign(new Error('Authentication request failed'), { status }); }
export function sessionToken(req) {
  return (req.headers.cookie ?? '').match(/(?:^|;\s*)hackadda_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

export async function sessionAccountFilter(sessions, req, options) {
  const token = sessionToken(req);
  if (!token) fail(401);
  const session = await sessions.findOne({ _id: digest(token), expiresAt: { $gt: new Date() } }, options);
  if (!session) fail(401);
  return { _id: session.accountId, emailVerified: true,
    $or: [{ sessionsRevokedAt: { $exists: false } }, { sessionsRevokedAt: { $lt: session.issuedAt ?? new Date(0) } }],
    isSuspended: { $ne: true }, hiddenByDeletion: { $ne: true } };
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + (await deriveKey(password, salt, 64)).toString('hex');
}
