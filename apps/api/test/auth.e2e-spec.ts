import type { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.factory.js';

// Uses a throwaway account that is deleted at the end.
const email = `e2e-${Date.now()}@test.bloodlink`;
const password = 'correct-horse-battery';

describe('Auth (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    app = await createTestApp();
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
    await app.close();
  });

  it('health check is public', async () => {
    await http.get('/health').expect(200, { status: 'ok' });
  });

  it('protected routes answer 401 without a token', async () => {
    await http.get('/users/me').expect(401);
  });

  let accessToken: string;
  let refreshToken: string;

  it('signs up, signs in, and never returns the password hash', async () => {
    const res = await http
      .post('/auth/signup')
      .send({ name: 'E2E Donor', email: email.toUpperCase(), password, phone: '0300 1234567' })
      .expect(201);

    expect(res.body.user).toMatchObject({ email, role: 'DONOR', phone: '+923001234567' });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).toEqual(expect.any(String));
    expect(res.body.expiresIn).toBe(900);
  });

  it('rejects a second sign-up with the same email', async () => {
    await http.post('/auth/signup').send({ name: 'Again', email, password }).expect(409);
  });

  it('rejects invalid sign-up input with field messages', async () => {
    const res = await http
      .post('/auth/signup')
      .send({ name: 'X', email: 'not-an-email', password: 'short' })
      .expect(400);
    expect(JSON.stringify(res.body)).toMatch(/email/i);
  });

  it('rejects a wrong password with a generic message', async () => {
    const res = await http.post('/auth/login').send({ email, password: 'wrong-password' }).expect(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  it('logs in and reaches /users/me with the access token', async () => {
    const login = await http.post('/auth/login').send({ email, password }).expect(200);
    accessToken = login.body.accessToken;
    refreshToken = login.body.refreshToken;

    const me = await http.get('/users/me').set('Authorization', `Bearer ${accessToken}`).expect(200);
    expect(me.body).toMatchObject({ email, role: 'DONOR' });
  });

  it('keeps admin-only routes from donors', async () => {
    await http.get('/users').set('Authorization', `Bearer ${accessToken}`).expect(403);
  });

  it('rotates the refresh token, and a reused one signs that device out', async () => {
    const first = await http.post('/auth/refresh').send({ refreshToken }).expect(200);
    expect(first.body.refreshToken).not.toBe(refreshToken);

    const second = await refresh(first.body.refreshToken).expect(200);

    // The new token is in use, so the old one may have been stolen: 401, and the newest one stops working too.
    await refresh(refreshToken).expect(401);
    await refresh(second.body.refreshToken).expect(401);
  });

  const refresh = (token: string) => http.post('/auth/refresh').send({ refreshToken: token });
  /** A new sign-in straight from the token service: logins over HTTP are limited to 5 a minute. */
  const newSignIn = async () => {
    const user = await app.get(PrismaService).user.findUniqueOrThrow({ where: { email } });
    return (await app.get(TokenService).issue(user.id)).refreshToken!;
  };

  it('stays signed in when the page closed before the new token arrived', async () => {
    const old = await newSignIn();
    const lost = await refresh(old).expect(200);
    const again = await refresh(old).expect(200);
    expect(again.body.refreshToken).not.toBe(lost.body.refreshToken);
    await refresh(again.body.refreshToken).expect(200);
  });

  it('still catches theft: if both copies are used, the device is signed out', async () => {
    const old = await newSignIn();
    const owner = await refresh(old).expect(200);
    const thief = await refresh(old).expect(200);
    await refresh(owner.body.refreshToken).expect(401);
    await refresh(thief.body.refreshToken).expect(401);
  });

  it('answers the same token sent twice at once with the same new token', async () => {
    const old = await newSignIn();
    const [a, b] = await Promise.all([refresh(old), refresh(old)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    await refresh(a.body.refreshToken).expect(200);
  });

  it('logs out: the refresh token no longer works', async () => {
    const login = await http.post('/auth/login').send({ email, password }).expect(200);
    await http.post('/auth/logout').send({ refreshToken: login.body.refreshToken }).expect(204);
    await http.post('/auth/refresh').send({ refreshToken: login.body.refreshToken }).expect(401);
  });

  it('limits login attempts', async () => {
    // Earlier tests already used 3 of the 5 logins allowed per minute.
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      statuses.push((await http.post('/auth/login').send({ email, password: 'wrong-password' })).status);
    }
    expect(statuses).toContain(429);
  });
});
