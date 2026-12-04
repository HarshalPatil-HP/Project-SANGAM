import 'dotenv/config';
import { createDatabase } from './config/database.js';
import { hashPassword } from './routes/auth.js';

const email = process.env.DEMO_EMAIL?.trim().toLowerCase();
const password = process.env.DEMO_PASSWORD;
const uri = process.env.MONGODB_URI;
const database = process.env.MONGODB_DATABASE;
const role = process.env.DEMO_ROLE || 'member';
if (process.env.NODE_ENV === 'production' || !database?.startsWith('hackadda_demo') ||
  !uri || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
  !password || password.length < 12 || Buffer.byteLength(password) > 256 ||
  !['member', 'operator'].includes(role)) {
  throw new Error('Use a hackadda_demo database with MONGODB_URI, DEMO_EMAIL, and a 12-character DEMO_PASSWORD');
}
const connection = createDatabase(uri, database);
try {
  await connection.check();
  const accounts = connection.db.collection('accounts');
  await accounts.createIndex({ email: 1 }, { unique: true });
  const result = await accounts.updateOne({ email }, {
    $setOnInsert: { email, passwordHash: await hashPassword(password), name: role === 'operator' ? 'Demo operator' : 'Demo member',
      role, emailVerified: true },
  }, { upsert: true });
  console.info(result.upsertedCount ? 'Demo account created.' : 'Account already exists.');
} catch {
  console.error('Could not provision the demo account.');
  process.exitCode = 1;
} finally {
  await connection.close();
}
