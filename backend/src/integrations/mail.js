import nodemailer from 'nodemailer';

export function createMailDelivery(env, origin, sendRequest = fetch) {
  const brevoKey = env.BREVO_API_KEY?.trim();
  const brevoFrom = env.BREVO_FROM_EMAIL?.trim();
  if (brevoKey && (!brevoFrom || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(brevoFrom))) {
    throw new Error('BREVO_FROM_EMAIL must be a verified sender email');
  }
  const endpoint = env.VERIFICATION_DELIVERY_URL ? new URL(env.VERIFICATION_DELIVERY_URL) : null;
  if (endpoint && (endpoint.protocol !== 'https:' || !env.VERIFICATION_DELIVERY_KEY)) {
    throw new Error('Email endpoint requires HTTPS and a key');
  }
  let transport;
  if (env.SMTP_HOST && !brevoKey) {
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
  return (kind, urlKey) => brevoKey || transport || endpoint ? async ({ email, token }) => {
    const link = new URL('/auth', origin);
    link.hash = kind + '=' + token;
    if (brevoKey) {
      const response = await sendRequest('https://api.brevo.com/v3/smtp/email', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { 'content-type': 'application/json', accept: 'application/json', 'api-key': brevoKey },
        body: JSON.stringify({
          sender: { name: env.BREVO_FROM_NAME || 'HackAdda', email: brevoFrom },
          to: [{ email }],
          subject: kind === 'verify' ? 'Verify your HackAdda account' : 'Reset your HackAdda password',
          textContent: 'Open this single-use link within 30 minutes:\n\n' + link.href,
        }),
      });
      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        const description = typeof detail.message === 'string' ? detail.message : '';
        let publicCode = 'EMAIL_PROVIDER_REJECTED';
        if (/\bip\b|ip address/i.test(description)) publicCode = 'EMAIL_IP_BLOCKED';
        else if (response.status === 401) publicCode = 'EMAIL_AUTH_FAILED';
        else if (/sender|from.*email/i.test(description)) publicCode = 'EMAIL_SENDER_REJECTED';
        else if (response.status === 403 || /activat|suspend|account.*validat/i.test(description)) publicCode = 'EMAIL_ACCOUNT_RESTRICTED';
        else if (response.status === 429 || /quota|credit/i.test(description)) publicCode = 'EMAIL_QUOTA_EXCEEDED';
        console.error(JSON.stringify({ event: 'email_delivery_failed', provider: 'brevo', status: response.status, category: publicCode }));
        throw Object.assign(new Error('Email delivery failed'), { publicCode });
      }
      await response.body?.cancel();
      return;
    }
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
