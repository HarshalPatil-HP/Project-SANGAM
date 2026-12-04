import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMailDelivery } from '../../src/integrations/mail.js';

test('Brevo sends verification and reset links to the original auth UI', async () => {
  const sent = [];
  const delivery = createMailDelivery({
    BREVO_API_KEY: 'test-only-key', BREVO_FROM_EMAIL: 'sender@example.test',
  }, new URL('https://sangam-one.vercel.app'), async (url, options) => {
    sent.push({ url, ...options, body: JSON.parse(options.body) });
    return new Response(null, { status: 201 });
  });
  for (const kind of ['verify', 'reset']) {
    await delivery(kind, kind + 'Url')({ email: 'recipient@example.test', token: 'test-token' });
  }
  assert.equal(sent[0].url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(sent[0].headers['api-key'], 'test-only-key');
  assert.equal(sent[0].body.sender.email, 'sender@example.test');
  assert.deepEqual(sent[0].body.to, [{ email: 'recipient@example.test' }]);
  assert.match(sent[0].body.textContent, /https:\/\/sangam-one\.vercel\.app\/auth#verify=test-token/);
  assert.match(sent[1].body.textContent, /\/auth#reset=test-token/);
});

test('Brevo errors propagate and incomplete sender configuration fails', async () => {
  assert.throws(() => createMailDelivery({ BREVO_API_KEY: 'test-only-key' }, new URL('https://example.test')));
  const delivery = createMailDelivery({
    BREVO_API_KEY: 'test-only-key', BREVO_FROM_EMAIL: 'sender@example.test',
  }, new URL('https://example.test'), async () => new Response(null, { status: 401 }));
  await assert.rejects(delivery('verify')({ email: 'recipient@example.test', token: 'test-token' }), /Email delivery failed/);
});

test('Brevo rejection categories preserve safe diagnostics without exposing provider content', async () => {
  for (const [status, message, code] of [
    [401, 'Key not found', 'EMAIL_AUTH_FAILED'],
    [401, 'Unrecognised IP address', 'EMAIL_IP_BLOCKED'],
    [400, 'sender is not valid', 'EMAIL_SENDER_REJECTED'],
    [403, 'Account is not activated', 'EMAIL_ACCOUNT_RESTRICTED'],
  ]) {
    const delivery = createMailDelivery({
      BREVO_API_KEY: 'test-only-key', BREVO_FROM_EMAIL: 'sender@example.test',
    }, new URL('https://example.test'), async () => Response.json({ message }, { status }));
    await assert.rejects(delivery('verify')({ email: 'recipient@example.test', token: 'test-token' }),
      (error) => error.publicCode === code && error.message === 'Email delivery failed');
  }
});
