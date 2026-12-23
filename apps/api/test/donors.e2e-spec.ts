import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './app.factory.js';

// Throwaway accounts, deleted at the end (their donor profile goes with them).
const stamp = Date.now();
const donorEmail = `e2e-donor-${stamp}@test.bloodlink`;
const requesterEmail = `e2e-requester-${stamp}@test.bloodlink`;
const password = 'correct-horse-battery';

const profile = {
  bloodGroup: 'A+',
  dateOfBirth: '1999-06-01',
  lastDonationAt: null,
  city: 'Rawalpindi',
  // Gwadar: far from the seeded and real requests, which saving a profile would match.
  location: { lat: 25.1216, lng: 62.3254 },
  notifyRadiusKm: 25,
  phone: '0312 3456789',
};

describe('Donor profile (e2e)', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let donorToken: string;
  let requesterToken: string;

  beforeAll(async () => {
    app = await createTestApp();
    http = request(app.getHttpServer());
    donorToken = (await http.post('/auth/signup').send({ name: 'E2E Donor', email: donorEmail, password }).expect(201)).body.accessToken;
    requesterToken = (
      await http.post('/auth/signup').send({ name: 'E2E Requester', email: requesterEmail, password, role: 'REQUESTER' }).expect(201)
    ).body.accessToken;
  });

  afterAll(async () => {
    const prisma = app.get(PrismaService);
    const users = await prisma.user.findMany({ where: { email: { in: [donorEmail, requesterEmail] } } });
    await prisma.refreshToken.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
    await prisma.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
    await app.close();
  });

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  it('answers 404 before the profile is set up', async () => {
    await http.get('/donors/me').set(auth(donorToken)).expect(404);
  });

  it('saves the profile with its map location and reports eligibility', async () => {
    const res = await http.put('/donors/me').set(auth(donorToken)).send(profile).expect(200);
    expect(res.body).toMatchObject({
      bloodGroup: 'A+',
      dateOfBirth: '1999-06-01',
      city: 'Rawalpindi',
      notifyRadiusKm: 25,
      phone: '+923123456789',
      available: true,
      eligibility: { eligible: true },
    });
    expect(res.body.location.lat).toBeCloseTo(25.1216, 4);
    expect(res.body.location.lng).toBeCloseTo(62.3254, 4);
  });

  it('updates the profile on a second save', async () => {
    const res = await http.put('/donors/me').set(auth(donorToken)).send({ ...profile, city: 'Islamabad' }).expect(200);
    expect(res.body.city).toBe('Islamabad');
  });

  it('pauses and resumes availability', async () => {
    const paused = await http.patch('/donors/me/availability').set(auth(donorToken)).send({ available: false }).expect(200);
    expect(paused.body.eligibility).toMatchObject({ eligible: false, reason: 'unavailable' });
    await http.patch('/donors/me/availability').set(auth(donorToken)).send({ available: true }).expect(200);
  });

  it('rejects invalid input with field messages', async () => {
    const res = await http
      .put('/donors/me')
      .set(auth(donorToken))
      .send({ ...profile, location: { lat: 51.5, lng: -0.12 } })
      .expect(400);
    expect(JSON.stringify(res.body)).toContain('location');
  });

  it('lets someone who signed up to request blood become a donor too', async () => {
    await http.get('/donors/me').set(auth(requesterToken)).expect(404);
    const res = await http.put('/donors/me').set(auth(requesterToken)).send(profile).expect(200);
    expect(res.body).toMatchObject({ bloodGroup: 'A+', eligibility: { eligible: true } });
  });

  it('needs a signed-in user', async () => {
    await http.get('/donors/me').expect(401);
  });
});
