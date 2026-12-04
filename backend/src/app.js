import express from 'express';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { createEventRouter } from './routes/events.js';

export function createApp({ checkDatabase, events, auth, workspace, frontendDirectory }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Request-Id': randomUUID(),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/v1/health/live', (_req, res) => {
    res.json({ success: true, data: { status: 'live' } });
  });
  app.get('/api/v1/health/ready', async (_req, res, next) => {
    try {
      await checkDatabase();
      res.json({ success: true, data: { status: 'ready' } });
    } catch {
      next(Object.assign(new Error('Database unavailable'), { status: 503 }));
    }
  });

  if (events) app.use('/api/v1/events', createEventRouter(events));
  if (auth) app.use('/api/v1/auth', auth);
  if (workspace) app.use('/api/v1', workspace);
  if (frontendDirectory) {
    app.use(express.static(frontendDirectory, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(frontendDirectory, 'index.html'));
    });
  }
  app.use((_req, _res, next) => next(Object.assign(new Error('Route not found'), { status: 404 })));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    const authMessages = {
      EMAIL_ALREADY_EXISTS: [409, 'Email already exists. Sign in, or use Inbox to resend your verification email.'],
      EMAIL_NOT_FOUND: [401, 'Email does not exist. Create an account first.'],
      INCORRECT_PASSWORD: [401, 'Incorrect password. Try again or reset your password.'],
      EMAIL_NOT_VERIFIED: [401, 'Please verify your email before signing in.'],
    };
    if (Object.hasOwn(authMessages, error.publicCode)) {
      const [status, message] = authMessages[error.publicCode];
      return res.status(status).json({ success: false, code: error.publicCode, message, errors: [] });
    }
    const deliveryMessages = {
      EMAIL_AUTH_FAILED: 'Brevo rejected the API key. Replace BREVO_API_KEY with a valid API key and redeploy.',
      EMAIL_IP_BLOCKED: 'Brevo blocked this server IP. Review the authorized IP settings in Brevo.',
      EMAIL_SENDER_REJECTED: 'Brevo rejected the sender. BREVO_FROM_EMAIL must match an approved sender in the same Brevo account.',
      EMAIL_ACCOUNT_RESTRICTED: 'Brevo restricted this account. Check transactional email activation and API permissions in Brevo.',
      EMAIL_QUOTA_EXCEEDED: 'The email provider limit was reached. Try again later or check the Brevo quota.',
      EMAIL_PROVIDER_REJECTED: 'Brevo rejected the email request. Review the email account configuration.',
    };
    if (Object.hasOwn(deliveryMessages, error.publicCode)) {
      return res.status(503).json({ success: false, code: error.publicCode, message: deliveryMessages[error.publicCode], errors: [] });
    }
    if (error.publicCode === 'EMAIL_NOT_CONFIGURED') {
      return res.status(503).json({
        success: false, code: 'EMAIL_NOT_CONFIGURED',
        message: 'Verification is unavailable. Enable demo verification or configure email delivery on the server.',
        errors: [],
      });
    }
    if (error.publicCode === 'EMAIL_DELIVERY_FAILED') {
      return res.status(503).json({
        success: false, code: 'EMAIL_DELIVERY_FAILED',
        message: 'The email provider could not send the verification email. Check the API key and verified sender configuration.',
        errors: [],
      });
    }
    const [status, code, message] = ({
      400: [400, 'INVALID_REQUEST', 'Invalid request input'],
      401: [401, 'UNAUTHENTICATED', 'Invalid credentials or session'],
      403: [403, 'FORBIDDEN', 'Action is not permitted'],
      409: [409, 'CONFLICT', 'The action conflicts with current state'],
      404: [404, 'NOT_FOUND', 'Route not found'],
      413: [413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds the limit'],
      429: [429, 'RATE_LIMITED', 'Too many requests'],
      503: [503, 'NOT_READY', 'Database unavailable'],
    })[error.status] ?? [500, 'INTERNAL_ERROR', 'Request could not be completed'];
    if (status >= 500) console.error(JSON.stringify({ status, code, requestId: res.get('X-Request-Id'), timestamp: new Date().toISOString() }));
    res.status(status).json({ success: false, code, message, errors: [] });
  });
  return app;
}
