import nodemailer from 'nodemailer';

export function createMailDelivery(env, origin) {
  const endpoint = env.VERIFICATION_DELIVERY_URL ? new URL(env.VERIFICATION_DELIVERY_URL) : null;
  if (endpoint && (endpoint.protocol !== 'https:' || !env.VERIFICATION_DELIVERY_KEY)) {
    throw new Error('Email endpoint requires HTTPS and a key');
  }
  let transport;
  if (env.SMTP_HOST) {
    const port = Number(env.SMTP_PORT || 587);
    if (!Number.isInteger(port) || port < 1 || port > 65535 || !env.SMTP_USER || !env.SMTP_PASSWORD || !env.SMTP_FROM) {
      throw new Error('SMTP settings are incomplete');
    }
    transport = nodemailer.createTransport({
      host: env.SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    });
  }
  return (kind, urlKey) => transport || endpoint ? async ({ email, token }) => {
    const link = new URL('/account', origin);
    link.hash = kind + '=' + token;
    if (transport) {
      await transport.sendMail({
        from: env.SMTP_FROM, to: email,
        subject: kind === 'verify' ? 'Verify your HackAdda account' : 'Reset your HackAdda password',
        text: 'Open this single-use link within 30 minutes:\n\n' + link.href,
      });
      return;
    }
    const response = await fetch(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + env.VERIFICATION_DELIVERY_KEY },
      body: JSON.stringify({ email, [urlKey]: link.href }),
    });
    await response.body?.cancel();
    if (!response.ok) throw new Error('Email delivery failed');
  } : undefined;
}
