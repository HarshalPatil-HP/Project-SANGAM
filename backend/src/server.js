import 'dotenv/config';
import { createApp } from './app.js';
import { createDatabase } from './config/database.js';
import { readConfig } from './config/env.js';
import { createEventRepository } from './repositories/events.js';
import { createAuthRouter } from './routes/auth.js';
import { createWorkspaceRouter } from './routes/workspace.js';
import { createMailDelivery } from './integrations/mail.js';
import path from 'node:path';
import { existsSync } from 'node:fs';

async function start() {
  const { port, uri, database } = readConfig(process.env);
  const connection = createDatabase(uri, database);
  const secure = process.env.NODE_ENV === 'production';
  const origin = new URL(process.env.WEB_ORIGIN ?? 'http://localhost:3000');
  if (secure && origin.protocol !== 'https:') throw new Error('WEB_ORIGIN must use HTTPS');
  const deliverLink = createMailDelivery(process.env, origin);
  const frontendDirectory = process.env.SERVE_FRONTEND === 'true' ? path.resolve('dist') : undefined;
  if (frontendDirectory && !existsSync(path.join(frontendDirectory, 'index.html'))) {
    throw new Error('Build the frontend before starting the combined server');
  }
  let indexes;
  const ensureIndexes = () => {
    indexes ??= Promise.all([
      connection.db.collection('accounts').createIndex({ email: 1 }, { unique: true }),
      connection.db.collection('accounts').createIndex({ 'verification.hash': 1 }, { sparse: true }),
      connection.db.collection('accounts').createIndex({ 'reset.hash': 1 }, { sparse: true }),
      connection.db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      connection.db.collection('auth_attempts').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      connection.db.collection('events').createIndex({ id: 1 }, { unique: true }),
      connection.db.collection('events').createIndex({ eventStartIso: 1, id: 1 }),
      connection.db.collection('event_saves').createIndex({ accountId: 1, eventId: 1 }, { unique: true }),
      connection.db.collection('memberships').createIndex({ accountId: 1, eventId: 1 },
        { unique: true, partialFilterExpression: { active: true } }),
      connection.db.collection('memberships').createIndex({ teamId: 1, active: 1 }),
      connection.db.collection('teams').createIndex({ eventId: 1, archived: 1, _id: 1 }),
      connection.db.collection('teams').createIndex({ leaderId: 1, archived: 1 }),
      connection.db.collection('openings').createIndex({ teamId: 1, closesAt: 1 }),
      connection.db.collection('join_requests').createIndex({ applicantId: 1, openingId: 1 },
        { unique: true, partialFilterExpression: { status: 'pending' } }),
      connection.db.collection('join_requests').createIndex({ teamId: 1, createdAt: -1 }),
      connection.db.collection('join_requests').createIndex({ eventId: 1, status: 1, applicantId: 1 }),
      connection.db.collection('reports').createIndex({ status: 1, createdAt: 1 }),
      connection.db.collection('reports').createIndex({ reporterId: 1, eventId: 1 },
        { unique: true, partialFilterExpression: { status: 'open' } }),
      connection.db.collection('organizers').createIndex({ status: 1 }),
      connection.db.collection('opportunity_marks').createIndex({ accountId: 1, kind: 1, opportunityId: 1 }, { unique: true }),
      connection.db.collection('events').createIndex({ organizerId: 1 }),
      connection.db.collection('event_registrations').createIndex({ eventId: 1, accountId: 1 }, { unique: true }),
      connection.db.collection('event_registrations').createIndex({ accountId: 1 }),
      connection.db.collection('event_registrations').createIndex({ batchId: 1 }, { sparse: true }),
      connection.db.collection('registration_consents').createIndex({ teamId: 1, accountId: 1 }, { unique: true }),
      connection.db.collection('opportunity_comments').createIndex({ opportunityId: 1, hidden: 1, createdAt: -1 }),
      connection.db.collection('notifications').createIndex({ accountId: 1, createdAt: -1 }),
      connection.db.collection('opportunities').createIndex({ sourceUrl: 1 },
        { unique: true, partialFilterExpression: { status: 'published' } }),
    ]).catch((error) => {
      indexes = undefined;
      throw error;
    });
    return indexes;
  };
  const checkDatabase = async () => {
    let stage = 'connection';
    try {
      await connection.check();
      stage = 'indexes';
      await ensureIndexes();
    } catch (error) {
      const categories = {
        18: 'authentication_failed', 13: 'permission_denied', 11000: 'duplicate_data',
        85: 'index_options_conflict', 86: 'index_definition_conflict',
        ECONNREFUSED: 'connection_refused', ENOTFOUND: 'dns_failed', ETIMEOUT: 'dns_timeout',
      };
      const category = categories[error.code] ?? (
        error.name === 'MongoServerSelectionError' ? 'server_unreachable' : 'database_check_failed'
      );
      console.error(JSON.stringify({ event: 'database_not_ready', stage, category }));
      throw error;
    }
  };
  const app = createApp({
    frontendDirectory,
    checkDatabase,
    events: createEventRepository(connection.db),
    workspace: createWorkspaceRouter({
      db: connection.db, transaction: connection.transaction, origin: origin.origin, ensureIndexes,
    }),
    auth: createAuthRouter(connection.db, {
      origin: origin.origin, secure, ensureIndexes,
      deliverVerification: deliverLink('verify', 'verificationUrl'),
      deliverReset: deliverLink('reset', 'resetUrl'),
      demoVerification: process.env.DEMO_EMAIL_VERIFICATION === 'true',
    }),
  });
  const server = app.listen(port, () => console.info(JSON.stringify({ event: 'api_listening', port })));
  server.on('error', async () => {
    console.error(JSON.stringify({ event: 'api_listener_failed' }));
    process.exitCode = 1;
    await connection.close();
  });
  function shutdown() {
    server.close(async (error) => {
      await connection.close();
      if (error) process.exitCode = 1;
    });
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch(() => {
  console.error(JSON.stringify({ event: 'api_startup_failed', configuration: ['API_PORT', 'MONGODB_URI', 'MONGODB_DATABASE'] }));
  process.exitCode = 1;
});
