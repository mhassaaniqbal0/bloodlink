import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import { EmailService, type Email } from './email.service.js';

const config = (values: Record<string, string | undefined>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService<
    never,
    true
  >;

const mail = (to: string): Email => ({
  to,
  subject: 's',
  html: '<p>h</p>',
  text: 't',
});

describe('EmailService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does nothing without an API key', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = new EmailService(
      config({ EMAIL_FROM: 'BloodLink <a@b.c>' }),
    );
    expect(service.enabled).toBe(false);
    expect((await service.send([mail('ali@example.com')])).size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('skips made-up test addresses and sends the rest in one batch', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new EmailService(
      config({ RESEND_API_KEY: 're_test', EMAIL_FROM: 'BloodLink <a@b.c>' }),
    );
    const sent = await service.send([
      mail('ali@example.com'),
      mail('donor@demo.bloodlink'),
      mail('donor7@seed.bloodlink'),
      mail('sara@example.com'),
    ]);
    expect([...sent]).toEqual(['ali@example.com', 'sara@example.com']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails/batch');
    expect(init.headers.Authorization).toBe('Bearer re_test');
    const body = JSON.parse(init.body);
    expect(body.map((e: Email) => e.to)).toEqual([
      'ali@example.com',
      'sara@example.com',
    ]);
    expect(body[0].from).toBe('BloodLink <a@b.c>');
  });

  it('splits more than 100 emails into batches and survives a refused batch', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new EmailService(
      config({ RESEND_API_KEY: 're_test', EMAIL_FROM: 'x' }),
    );
    const emails = Array.from({ length: 130 }, (_, i) =>
      mail(`d${i}@example.com`),
    );
    expect((await service.send(emails)).size).toBe(100);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
