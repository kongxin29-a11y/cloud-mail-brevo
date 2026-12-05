export const normalizeMessageId = value => String(value || '').trim().replace(/^<|>$/g, '');

export async function sendBrevoEmail(apiKey, params, fetcher = fetch) {
  if (!apiKey?.trim()) throw new Error('Brevo API Key is not configured');
  if (!params.receiveEmail?.length || params.receiveEmail.length > 99) throw new Error('Brevo: select 1–99 recipients, or use separate sending');
  const body = {
    sender: { email: params.accountEmail, name: params.name },
    to: params.receiveEmail.map(email => ({ email })),
    ...(params.ccEmail?.length ? { cc: params.ccEmail.map(email => ({ email })) } : {}),
    ...(params.bccEmail?.length ? { bcc: params.bccEmail.map(email => ({ email })) } : {}),
    replyTo: { email: params.accountEmail, name: params.name },
    subject: params.subject,
  };
  if (params.text) body.textContent = params.text;
  if (params.html) body.htmlContent = params.html;
  if (!body.textContent && !body.htmlContent) body.textContent = ' ';
  if (params.attachments?.length) body.attachment = params.attachments;
  // Standard In-Reply-To/References headers are not guaranteed by Brevo's HTTP API.
  let response;
  try {
    response = await fetcher('https://api.brevo.com/v3/smtp/email', {
      method: 'POST', headers: { 'api-key': apiKey.trim(), 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new Error('Brevo connection failed or timed out. Check Brevo logs before retrying to avoid duplicate mail.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = String(result.message || result.code || 'Request rejected').replaceAll(apiKey.trim(), '[redacted]');
    throw new Error(`Brevo (${response.status}): ${detail}`);
  }
  if (!result.messageId) throw new Error('Brevo accepted the request without a message ID. Check Brevo logs before retrying.');
  return { data: { id: normalizeMessageId(result.messageId) } };
}

export function parseBrevoEvent(body) {
  const id = normalizeMessageId(body?.['message-id']);
  const statuses = { delivered: 2, hard_bounce: 3, hardBounce: 3, soft_bounce: 5, softBounce: 5,
    spam: 4, deferred: 5, blocked: 8, invalid_email: 8, invalid: 8, error: 8 };
  const status = Object.hasOwn(statuses, body?.event) ? statuses[body.event] : undefined;
  if (!id || status === undefined) return null;
  return { resendEmailId: id, status, message: body.reason ? JSON.stringify({ message: body.reason }) : null };
}

export async function validWebhookToken(expected, supplied) {
  if (!expected || !supplied) return false;
  const digest = value => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  const [a, b] = await Promise.all([digest(expected), digest(supplied)]);
  const aa = new Uint8Array(a), bb = new Uint8Array(b);
  let difference = 0;
  for (let i = 0; i < aa.length; i++) difference |= aa[i] ^ bb[i];
  return difference === 0;
}
