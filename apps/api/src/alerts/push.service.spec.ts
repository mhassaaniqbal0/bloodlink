import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service.js';

const sendNotification = vi.fn();
vi.mock('web-push', () => {
  class WebPushError extends Error {
    constructor(public statusCode: number) {
      super(`push failed ${statusCode}`);
    }
  }
  return { sendNotification, WebPushError };
});
const { PushService } = await import('./push.service.js');
const { WebPushError } = (await import('web-push')) as unknown as {
  WebPushError: new (code: number) => Error;
};

const config = (values: Record<string, string | undefined>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService<
    never,
    true
  >;
const keys = {
  VAPID_PUBLIC_KEY: 'pub',
  VAPID_PRIVATE_KEY: 'priv',
  VAPID_SUBJECT: 'https://example.com',
};
const message = { title: 't', body: 'b', url: '/requests/r1' };

describe('PushService', () => {
  const findMany = vi.fn();
  const deleteMany = vi.fn();
  const prisma = {
    pushSubscription: { findMany, deleteMany },
  } as unknown as PrismaService;

  beforeEach(() => {
    vi.clearAllMocks();
    findMany.mockResolvedValue([
      {
        id: 's1',
        userId: 'u1',
        endpoint: 'https://push.example/1',
        p256dh: 'k1',
        auth: 'a1',
      },
      {
        id: 's2',
        userId: 'u1',
        endpoint: 'https://push.example/2',
        p256dh: 'k2',
        auth: 'a2',
      },
      {
        id: 's3',
        userId: 'u2',
        endpoint: 'https://push.example/3',
        p256dh: 'k3',
        auth: 'a3',
      },
    ]);
  });

  it('is switched off without VAPID keys', async () => {
    const service = new PushService(prisma, config({}));
    expect(service.publicKey).toBeNull();
    expect((await service.sendToUsers([{ userId: 'u1', message }])).size).toBe(
      0,
    );
    expect(findMany).not.toHaveBeenCalled();
  });

  it('sends to every device and forgets devices the push service says are gone', async () => {
    sendNotification
      .mockResolvedValueOnce({ statusCode: 201 })
      .mockRejectedValueOnce(new WebPushError(410))
      .mockRejectedValueOnce(new WebPushError(500));
    const service = new PushService(prisma, config(keys));
    const reached = await service.sendToUsers([
      { userId: 'u1', message },
      { userId: 'u2', message: { ...message, title: 'other' } },
    ]);
    // u1 has one working device out of two; u2's only device failed.
    expect([...reached]).toEqual(['u1']);
    expect(sendNotification).toHaveBeenCalledTimes(3);
    expect(JSON.parse(sendNotification.mock.calls[2][1])).toMatchObject({
      title: 'other',
    });
    expect(sendNotification.mock.calls[0][2]).toMatchObject({
      vapidDetails: {
        subject: 'https://example.com',
        publicKey: 'pub',
        privateKey: 'priv',
      },
    });
    // Only the 410 device is removed; a 500 may be temporary.
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['s2'] } } });
  });
});
