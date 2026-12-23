import type { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.factory.js';

const stamp = Date.now();
const endpoint = `https://push.example.test/e2e-${stamp}`;
const subscription = {
  endpoint,
  keys: { p256dh: 'BPublicKeyForTests', auth: 'authSecret' },
};

describe('Push subscriptions (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  const users: Record<string, { id: string; token: string }> = {};

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    http = request(app.getHttpServer());
    for (const key of ['first', 'second']) {
      const user = await prisma.user.create({
        data: {
          name: `E2E ${key}`,
          email: `e2e-push-${key}-${stamp}@test.bloodlink`,
          passwordHash: 'unused',
        },
      });
      users[key] = {
        id: user.id,
        token: (
          await app.get(TokenService).issue(user.id, { method: 'password' })
        ).accessToken,
      };
    }
  });

  afterAll(async () => {
    const ids = Object.values(users).map((u) => u.id);
    await prisma.refreshToken.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  const as = (key: string) => ({ Authorization: `Bearer ${users[key].token}` });

  it('gives anyone the public key browsers subscribe with', async () => {
    const res = await http.get('/push/key').expect(200);
    expect(typeof res.body.publicKey).toBe('string');
    expect(res.body.publicKey.length).toBeGreaterThan(40);
  });

  it('saves a device, and moves it to whoever subscribes on it last', async () => {
    await http.post('/push/subscriptions').send(subscription).expect(401);
    await http
      .post('/push/subscriptions')
      .set(as('first'))
      .send(subscription)
      .expect(204);
    await http
      .post('/push/subscriptions')
      .set(as('first'))
      .send(subscription)
      .expect(204);
    expect(
      await prisma.pushSubscription.findMany({ where: { endpoint } }),
    ).toEqual([
      expect.objectContaining({
        userId: users.first.id,
        p256dh: 'BPublicKeyForTests',
      }),
    ]);

    await http
      .post('/push/subscriptions')
      .set(as('second'))
      .send(subscription)
      .expect(204);
    const stored = await prisma.pushSubscription.findUnique({
      where: { endpoint },
    });
    expect(stored!.userId).toBe(users.second.id);
  });

  it('only lets a user remove their own device', async () => {
    await http
      .delete('/push/subscriptions')
      .set(as('first'))
      .send({ endpoint })
      .expect(204);
    expect(await prisma.pushSubscription.count({ where: { endpoint } })).toBe(
      1,
    );
    await http
      .delete('/push/subscriptions')
      .set(as('second'))
      .send({ endpoint })
      .expect(204);
    expect(await prisma.pushSubscription.count({ where: { endpoint } })).toBe(
      0,
    );
  });

  it('rejects subscriptions that are not https or are missing keys', async () => {
    await http
      .post('/push/subscriptions')
      .set(as('first'))
      .send({ ...subscription, endpoint: 'http://push.example.test/x' })
      .expect(400);
    await http
      .post('/push/subscriptions')
      .set(as('first'))
      .send({ endpoint })
      .expect(400);
  });
});
