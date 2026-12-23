import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DEMO_HOURS, DemoService } from '../src/demo/demo.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { DonorMatchingService } from '../src/requests/donor-matching.service.js';
import { createTestApp } from './app.factory.js';

const PIMS = { lat: 33.7041, lng: 73.0551 };
const stamp = Date.now();

describe('Private demos (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  const groups: string[] = [];
  const realIds: string[] = [];
  let first: { id: string; auth: { Authorization: string } };
  let second: typeof first;

  async function startDemo() {
    const res = await http.post('/auth/demo').expect(201);
    expect(res.body.user).toMatchObject({ demo: true, phone: null });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    const { demoGroup } = await prisma.user.findUniqueOrThrow({ where: { id: res.body.user.id } });
    groups.push(demoGroup!);
    return { id: res.body.user.id as string, auth: { Authorization: `Bearer ${res.body.accessToken}` } };
  }

  /** A real account that can donate, next to the demo hospital. */
  async function realDonor() {
    const { id } = await prisma.user.create({
      data: { name: 'E2E real', email: `e2e-demo-real-${stamp}@test.bloodlink`, passwordHash: 'unused', role: 'DONOR' },
    });
    realIds.push(id);
    await prisma.$executeRaw`
      INSERT INTO "DonorProfile" ("userId", "bloodGroup", "dateOfBirth", "available", "city", "location", "notifyRadiusKm", "updatedAt")
      VALUES (${id}, 'O_NEG'::"BloodGroup", '1995-01-01'::date, true, 'Islamabad',
        ST_SetSRID(ST_MakePoint(${PIMS.lng}, ${PIMS.lat}), 4326)::geography, 25, now())`;
    return id;
  }

  const groupOf = async (userIds: string[]) =>
    new Set((await prisma.user.findMany({ where: { id: { in: userIds } } })).map((u) => u.demoGroup));

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    http = request(app.getHttpServer());
    await realDonor();
    first = await startDemo();
    second = await startDemo();
  });

  afterAll(async () => {
    const ids = (
      await prisma.user.findMany({ where: { OR: [{ demoGroup: { in: groups } }, { id: { in: realIds } }] } })
    ).map((u) => u.id);
    await prisma.bloodRequest.deleteMany({ where: { requesterId: { in: ids } } });
    await prisma.refreshToken.deleteMany({ where: { userId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it('starts with one open sample request that a donor has answered, and no phone numbers', async () => {
    const { body } = await http.get('/requests/nearby').set(first.auth).expect(200);
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({ patientName: 'Sample patient', status: 'OPEN', unitsNeeded: 2, unitsPledged: 1 });
    const pledged = await http.post(`/requests/${body[0].id}/pledge`).set(first.auth).expect(200);
    expect(pledged.body).toMatchObject({ status: 'COVERED', contact: { name: 'Bilal', phone: null } });
  });

  it('only matches a visitor’s request to donors in the same demo, and one of them answers', async () => {
    const { body } = await http
      .post('/requests')
      .set(first.auth)
      .send({
        patientName: 'Visitor patient', bloodGroup: 'B+', unitsNeeded: 1, hospitalName: 'PIMS', city: 'Islamabad',
        location: PIMS, urgency: 'URGENT', expiresInHours: 6, contactPhone: '0333 1112233',
      })
      .expect(201);
    const matched = (await prisma.requestMatch.findMany({ where: { requestId: body.id } })).map((m) => m.donorId);
    expect(matched.length).toBeGreaterThan(0);
    expect(await groupOf(matched)).toEqual(new Set([groups[0]]));

    await app.get(DemoService).respond(body.id);
    const own = await http.get(`/requests/${body.id}`).set(first.auth).expect(200);
    expect(own.body).toMatchObject({ status: 'COVERED', unitsPledged: 1 });
    expect(own.body.pledges[0].donor.phone).toBeNull();
    // Another visitor can't see it.
    await http.get(`/requests/${body.id}`).set(second.auth).expect(404);
  });

  it('never matches real requests to demo donors, or real donors to demo requests', async () => {
    const matching = app.get(DonorMatchingService);
    const requester = await prisma.user.create({
      data: { name: 'E2E asker', email: `e2e-demo-asker-${stamp}@test.bloodlink`, passwordHash: 'unused', role: 'REQUESTER' },
    });
    realIds.push(requester.id);
    const { donors } = await matching.findMatches({
      bloodGroup: 'B+', unitsNeeded: 10, location: PIMS, excludeUserId: requester.id, now: new Date(),
    });
    const ids = donors.map((d) => d.userId);
    expect(ids).toContain(realIds[0]);
    expect(await groupOf(ids)).toEqual(new Set([null]));

    // The second demo's sample request is open and close by, but not for a real donor.
    const open = (await matching.findOpenRequestsFor(realIds[0], new Date())).map((r) => r.requestId);
    const owners = await prisma.bloodRequest.findMany({ where: { id: { in: open } }, select: { requesterId: true } });
    expect([...(await groupOf(owners.map((o) => o.requesterId)))].filter((g) => g !== null)).toEqual([]);
  });

  it('deletes demos after a day and leaves real accounts alone', async () => {
    const service = app.get(DemoService);
    const real = await prisma.user.count({ where: { demoGroup: null } });
    await service.deleteOld();
    expect(await prisma.user.count({ where: { demoGroup: groups[1] } })).toBe(10);

    await prisma.user.updateMany({
      where: { demoGroup: groups[1] },
      data: { createdAt: new Date(Date.now() - (DEMO_HOURS + 1) * 3600_000) },
    });
    await service.deleteOld();
    expect(await prisma.user.count({ where: { demoGroup: groups[1] } })).toBe(0);
    expect(await prisma.user.count({ where: { demoGroup: groups[0] } })).toBe(10);
    expect(await prisma.user.count({ where: { demoGroup: null } })).toBe(real);
    await http.get('/users/me').set(second.auth).expect(401);
  });
});
