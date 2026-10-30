import { describe, it, expect, vi, afterEach } from 'vitest';
vi.mock('../src/service/r2-service', () => ({ default: { putObj: vi.fn(async () => {}) } }));
import emailService from '../src/service/email-service';
import r2Service from '../src/service/r2-service';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe('Brevo service integration', () => {
  it('converts normal attachments to the real Brevo schema', async () => {
    expect(await emailService.toBrevoAttachments([{ filename: 'note.txt', content: 'data:text/plain;base64,aGk=', type: 'text/plain' }]))
      .toEqual([{ name: 'note.txt', content: 'aGk=' }]);
    expect(await emailService.toBrevoAttachments([{ filename: 'bytes.txt', content: new Uint8Array([104, 105]) }]))
      .toEqual([{ name: 'bytes.txt', content: 'aGk=' }]);
  });
  it('uploads inline images before sending and emits public URLs rather than CID attachments', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ messageId: '<test-id>' }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    await emailService.sendByBrevo({ req: { url: 'https://mail.example.com/email/send' } }, 'test-key', {
      accountEmail: 'me@example.com', name: 'Me', receiveEmail: ['other@example.net'], subject: 'Image',
      html: '<html><body><img src="cid:pic"></body></html>',
      attachments: [{ contentId: 'pic', key: 'attachments/pic.png', buff: new Uint8Array([1]), mimeType: 'image/png', content: 'AQ==' },
        { filename: 'note.txt', content: 'aGk=' }],
    });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.htmlContent).toContain('https://mail.example.com/oss/attachments/pic.png');
    expect(body.htmlContent).not.toContain('cid:');
    expect(body.attachment).toEqual([{ name: 'note.txt', content: 'aGk=' }]);
    expect(r2Service.putObj).toHaveBeenCalled();
  });
  it('preserves completed recipients and stops at the first separate-send error', async () => {
    const send = vi.spyOn(emailService, 'sendByBrevo').mockResolvedValueOnce({ data: { id: 'first' } }).mockRejectedValueOnce(new Error('Quota exceeded'));
    const save = vi.spyOn(emailService, 'saveSentEmail').mockImplementation(async (_, params) => params);
    const results = [];
    for await (const result of emailService.sendBrevo({}, { separate: true, resendToken: 'key', sendParams: { receiveEmail: ['a@x.test', 'b@x.test', 'c@x.test'] }, saveParams: {} })) results.push(result);
    expect(send).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenCalledTimes(1);
    expect(results[0].emails[0].receiveEmail).toEqual(['a@x.test']);
    expect(results[1].error.message).toBe('Quota exceeded');
  });
});
