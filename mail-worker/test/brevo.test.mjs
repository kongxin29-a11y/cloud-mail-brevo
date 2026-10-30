import test from 'node:test';
import assert from 'node:assert/strict';
import { sendBrevoEmail, parseBrevoEvent, validWebhookToken } from '../src/lib/brevo.mjs';
const params = { name: 'Sender', accountEmail: 'sender@example.com', receiveEmail: ['one@example.net'], subject: 'Test', text: 'hello', html: '<p>hello</p>' };
test('maps recipients, body, attachments, API key and response ID', async () => {
  let request;
  const result = await sendBrevoEmail(' test-key ', { ...params, attachments: [{ name: 'note.txt', content: 'aGk=' }] }, async (url, init) => {
    request = { url, ...init }; return new Response(JSON.stringify({ messageId: '<123@brevo>' }), { status: 201 });
  });
  assert.equal(request.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(request.headers['api-key'], 'test-key');
  const body = JSON.parse(request.body);
  assert.deepEqual(body.to, [{ email: 'one@example.net' }]);
  assert.deepEqual(body.attachment, [{ name: 'note.txt', content: 'aGk=' }]);
  assert.equal(body.htmlContent, params.html);
  assert.equal(result.data.id, '123@brevo');
});
test('API rejection and rate limit fail without retries', async () => {
  for (const status of [400, 401, 429, 500]) {
    let calls = 0;
    await assert.rejects(sendBrevoEmail('key', params, async () => {
      calls++; return new Response(JSON.stringify({ message: 'Rejected' }), { status });
    }), /Brevo/);
    assert.equal(calls, 1);
  }
});
test('ambiguous network or success responses require checking logs', async () => {
  await assert.rejects(sendBrevoEmail('key', params, async () => { throw Error('offline'); }), /Check Brevo logs/);
  await assert.rejects(sendBrevoEmail('key', params, async () => new Response('{}', { status: 201 })), /without a message ID/);
});
test('invalid key and recipient counts never call API', async () => {
  const unexpected = () => { throw Error('must not fetch'); };
  await assert.rejects(sendBrevoEmail('', params, unexpected), /not configured/);
  await assert.rejects(sendBrevoEmail('key', { ...params, receiveEmail: Array(100).fill('a@b.c') }, unexpected), /1–99/);
});
test('webhooks normalize IDs and ignore open/click/request events', () => {
  assert.deepEqual(parseBrevoEvent({ event: 'delivered', 'message-id': '<id>' }), { resendEmailId: 'id', status: 2, message: null });
  assert.equal(parseBrevoEvent({ event: 'hard_bounce', 'message-id': 'id' }).status, 3);
  for (const event of ['request', 'opened', 'click', 'unknown']) assert.equal(parseBrevoEvent({ event, 'message-id': 'id' }), null);
  assert.equal(parseBrevoEvent({ event: 'delivered' }), null);
  assert.equal(parseBrevoEvent(null), null);
});
test('webhook authentication fails closed', async () => {
  assert.equal(await validWebhookToken('', ''), false);
  assert.equal(await validWebhookToken('secret', 'wrong'), false);
  assert.equal(await validWebhookToken('secret', 'secret'), true);
});
