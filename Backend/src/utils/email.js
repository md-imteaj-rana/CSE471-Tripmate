const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

let warnedMissingConfig = false;

export function isEmailConfigured() {
  return Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);
}

export async function sendEmail({ to, toName, subject, text }) {
  if (!to) return false;

  if (!isEmailConfigured()) {
    if (!warnedMissingConfig) {
      console.info('Email alerts are off: set BREVO_API_KEY and EMAIL_FROM in Backend/.env to turn them on.');
      warnedMissingConfig = true;
    }
    return false;
  }

  try {
    const response = await fetch(BREVO_URL, {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { email: process.env.EMAIL_FROM, name: process.env.EMAIL_FROM_NAME || 'TripMate' },
        to: [{ email: to, ...(toName && { name: toName }) }],
        subject,
        textContent: text,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.warn(`Email to ${to} was not sent (Brevo responded ${response.status}).`);
      return false;
    }
    return true;
  } catch (error) {
    console.warn(`Email to ${to} was not sent:`, error.message);
    return false;
  }
}
