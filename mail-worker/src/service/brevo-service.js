import emailService from './email-service';
import { parseBrevoEvent } from '../lib/brevo.mjs';
export default {
  async webhooks(c, body) {
    for (const event of Array.isArray(body) ? body : [body]) {
      const params = parseBrevoEvent(event);
      if (params) await emailService.updateEmailStatus(c, params);
    }
  }
};
