import brevoService from '../service/brevo-service';
import { validWebhookToken } from '../lib/brevo.mjs';
import app from '../hono/hono';
app.post('/webhooks', async c => {
  if (!await validWebhookToken(c.env.BREVO_WEBHOOK_SECRET, c.req.header('X-Brevo-Token'))) return c.text('Unauthorized', 401);
  let body;
  try { body = await c.req.json(); } catch { return c.text('Invalid JSON', 400); }
  try {
    await brevoService.webhooks(c, body);
    return c.text('success', 200);
  } catch { return c.text('Unable to persist webhook', 500); }
});
