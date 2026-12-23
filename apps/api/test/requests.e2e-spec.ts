import type { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { AlertsService } from '../src/alerts/alerts.service.js';
import { EmailService } from '../src/alerts/email.service.js';
import { PushService } from '../src/alerts/push.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { LateDonorsService } from '../src/requests/late-donors.service.js';
import { RequestExpiryService } from '../src/requests/request-expiry.service.js';
import { createTestApp } from './app.factory.js';

/**
 * Runs in Quetta, far from the seeded Islamabad/Rawalpindi donors, with
 * throwaway accounts created directly (sign-up is rate limited) and deleted
 * at the end.
 */
const stamp = Date.now();
const QUETTA = { lat: 30.1798, lng: 66.975 };
const KM_LAT = 1 / 111.2; // degrees of latitude per km
const north = (km: number) => ({
  lat: QUETTA.lat + km * KM_LAT,
  lng: QUETTA.lng,
});
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

type Donor = {
  key: string;
  bloodGroup: 'O_NEG' | 'O_POS' | 'A_POS' | 'B_POS';
  km: number;
  notifyRadiusKm?: number;
  available?: boolean;
  lastDonationAt?: Date | null;
  dateOfBirth?: string;
};

// A request for B+ can take O-, O+, B- and B+.
const DONORS: Donor[] = [
  { key: 'oNeg2km', bloodGroup: 'O_NEG', km: 2 },
  { key: 'bPos7km', bloodGroup: 'B_POS', km: 7 },
  { key: 'oPos20km', bloodGroup: 'O_POS', km: 20, notifyRadiusKm: 25 },
  { key: 'aPos1km', bloodGroup: 'A_POS', km: 1 }, // incompatible
  {
    key: 'donatedRecently',
    bloodGroup: 'B_POS',
    km: 3,
    lastDonationAt: daysAgo(30),
  },
  { key: 'paused', bloodGroup: 'B_POS', km: 4, available: false },
  { key: 'tooOld', bloodGroup: 'B_POS', km: 2, dateOfBirth: '1950-01-01' },
  { key: 'outsideOwnRadius', bloodGroup: 'B_POS', km: 20, notifyRadiusKm: 10 },
];

const newRequest = {
  patientName: 'E2E Patient',
  bloodGroup: 'B+',
  unitsNeeded: 1,
  hospitalName: 'Bolan Medical Complex',
  city: 'Quetta',
  location: QUETTA,
  urgency: 'CRITICAL',
  expiresInHours: 6,
  contactPhone: '0333 1112233',
};

/** Waits for the next `request.changed` event on this socket. */
const nextChange = (socket: Socket) =>
  new Promise<{ id: string }>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('no request.changed event')),
      5000,
    );
    socket.once('request.changed', (e: { id: string }) => {
      clearTimeout(timer);
      resolve(e);
    });
  });

describe('Blood requests and matching (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let requestId: string;
  let postAlert: ReturnType<typeof vi.spyOn>;
  let pledgeAlert: ReturnType<typeof vi.spyOn>;
  let secondRequestId: string;
  let expiringRequestId: string;

  async function makeUser(
    key: string,
    role: 'DONOR' | 'REQUESTER' | 'HOSPITAL',
  ) {
    const user = await prisma.user.create({
      data: {
        name: `E2E ${key}`,
        email: `e2e-${key}-${stamp}@test.bloodlink`.toLowerCase(),
        passwordHash: 'unused',
        phone: role === 'DONOR' ? '+923001234567' : null,
        role,
      },
    });
    ids[key] = user.id;
    tokens[key] = (
      await app.get(TokenService).issue(user.id, { method: 'password' })
    ).accessToken;
    return user.id;
  }

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0); // a real port, for the socket.io tests
    prisma = app.get(PrismaService);
    // Watch alerts without changing them.
    postAlert = vi.spyOn(app.get(AlertsService), 'requestPosted');
    pledgeAlert = vi.spyOn(app.get(AlertsService), 'donorPledged');
    http = request(app.getHttpServer());
    await makeUser('requester', 'REQUESTER');
    for (const d of DONORS) {
      const userId = await makeUser(d.key, 'DONOR');
      const at = north(d.km);
      await prisma.$executeRaw`
        INSERT INTO "DonorProfile" ("userId", "bloodGroup", "dateOfBirth", "lastDonationAt", "available", "city",
          "location", "notifyRadiusKm", "updatedAt")
        VALUES (${userId}, ${d.bloodGroup}::"BloodGroup", ${d.dateOfBirth ?? '1995-01-01'}::date, ${d.lastDonationAt ?? null},
          ${d.available ?? true}, 'Quetta', ST_SetSRID(ST_MakePoint(${at.lng}, ${at.lat}), 4326)::geography,
          ${d.notifyRadiusKm ?? 25}, now())`;
    }
  });

  afterAll(async () => {
    const userIds = Object.values(ids);
    await prisma.bloodRequest.deleteMany({
      where: { requesterId: { in: userIds } },
    });
    await prisma.refreshToken.deleteMany({
      where: { userId: { in: userIds } },
    });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  });

  const as = (key: string) => ({ Authorization: `Bearer ${tokens[key]}` });

  it('widens the search until it has 3 donors per unit, skipping ineligible and out-of-range donors', async () => {
    const res = await http
      .post('/requests')
      .set(as('requester'))
      .send(newRequest)
      .expect(201);
    requestId = res.body.id;
    expect(res.body).toMatchObject({
      bloodGroup: 'B+',
      status: 'OPEN',
      unitsNeeded: 1,
      unitsPledged: 0,
      matchedDonors: 3,
      searchRadiusKm: 25,
      pledges: [],
    });

    const matched = await prisma.requestMatch.findMany({
      where: { requestId },
      orderBy: { distanceKm: 'asc' },
    });
    expect(matched.map((m) => m.donorId)).toEqual([
      ids.oNeg2km,
      ids.bPos7km,
      ids.oPos20km,
    ]);
    expect(matched[0].distanceKm).toBeCloseTo(2, 0);

    const alerts = await prisma.notification.count({
      where: { userId: { in: Object.values(ids) }, type: 'BLOOD_REQUEST' },
    });
    expect(alerts).toBe(3);
    expect(postAlert).toHaveBeenCalledWith(requestId);
  });

  it('alerts matched donors by push and email, without the patient’s name', async () => {
    const push = vi
      .spyOn(app.get(PushService), 'sendToUsers')
      .mockResolvedValue(new Set([ids.oNeg2km]));
    const email = vi
      .spyOn(app.get(EmailService), 'send')
      .mockResolvedValue(
        new Set([`e2e-bPos7km-${stamp}@test.bloodlink`.toLowerCase()]),
      );
    try {
      const view = async () =>
        (
          await http
            .get(`/requests/${requestId}`)
            .set(as('requester'))
            .expect(200)
        ).body;

      // One donor by push and one by email, out of three matched.
      expect(await app.get(AlertsService).requestPosted(requestId)).toBe(2);
      const own = await view();
      expect(own).toMatchObject({ matchedDonors: 3, alertedDonors: 2 });
      expect(own.farthestDonorKm).toBeCloseTo(20, 0);

      const pushed = push.mock.calls[0][0];
      expect(pushed.map((p) => p.userId)).toEqual([
        ids.oNeg2km,
        ids.bPos7km,
        ids.oPos20km,
      ]);
      expect(pushed[0].message).toEqual({
        title: 'Critical: B+ blood needed 2 km away',
        body: 'Bolan Medical Complex, Quetta. Tap to see if you can help.',
        url: `/requests/${requestId}`,
        tag: `request-${requestId}`,
      });

      const emails = email.mock.calls[0][0];
      expect(emails.map((e) => e.to)).toEqual(
        ['oNeg2km', 'bPos7km', 'oPos20km'].map((k) =>
          `e2e-${k}-${stamp}@test.bloodlink`.toLowerCase(),
        ),
      );
      expect(emails[1].subject).toBe('Critical: B+ blood needed 7 km from you');
      // Alerts can show on a lock screen, so they never name the patient.
      expect(JSON.stringify([pushed, emails])).not.toContain('E2E Patient');

      // When a donor pledges, the requester's devices are told.
      push.mockClear();
      await app.get(AlertsService).donorPledged(requestId, ids.bPos7km);
      expect(push).toHaveBeenCalledWith([
        {
          userId: ids.requester,
          message: expect.objectContaining({
            title: 'E2E bPos7km is on the way',
          }),
        },
      ]);
    } finally {
      push.mockRestore();
      email.mockRestore();
    }
  });

  it('says nobody was alerted when the matched donors have alerts off', async () => {
    const res = await http
      .post('/requests')
      .set(as('requester'))
      .send(newRequest)
      .expect(201);
    const id = res.body.id as string;
    try {
      // Test donors have no device and are never emailed. Sending runs after the response.
      await vi.waitFor(
        async () => {
          const own = await http
            .get(`/requests/${id}`)
            .set(as('requester'))
            .expect(200);
          expect(own.body).toMatchObject({
            matchedDonors: 3,
            alertedDonors: 0,
          });
        },
        { timeout: 10_000, interval: 500 },
      );
    } finally {
      await prisma.notification.deleteMany({
        where: { payload: { path: ['requestId'], equals: id } },
      });
      await prisma.bloodRequest.delete({ where: { id } });
    }
  });

  it('shows the request to alerted donors with their distance, and hides it from everyone else', async () => {
    const nearby = await http
      .get('/requests/nearby')
      .set(as('oNeg2km'))
      .expect(200);
    expect(nearby.body).toHaveLength(1);
    expect(nearby.body[0]).toMatchObject({
      id: requestId,
      distanceKm: 2,
      myPledge: null,
      hospitalName: 'Bolan Medical Complex',
    });

    expect(
      (await http.get('/requests/nearby').set(as('aPos1km')).expect(200)).body,
    ).toEqual([]);
    await http.get(`/requests/${requestId}`).set(as('aPos1km')).expect(404);
    await http.get(`/requests/${requestId}`).set(as('bPos7km')).expect(200);
  });

  it('marks the request covered once enough donors pledge, and reopens it if one withdraws', async () => {
    const going = await http
      .post(`/requests/${requestId}/pledge`)
      .set(as('oNeg2km'))
      .expect(200);
    expect(going.body).toMatchObject({
      status: 'COVERED',
      unitsPledged: 1,
      myPledge: 'GOING',
    });
    expect(pledgeAlert).toHaveBeenCalledWith(requestId, ids.oNeg2km);

    // Pledging twice changes nothing.
    await http
      .post(`/requests/${requestId}/pledge`)
      .set(as('oNeg2km'))
      .expect(200);

    const late = await http
      .post(`/requests/${requestId}/pledge`)
      .set(as('bPos7km'))
      .expect(409);
    expect(late.body.message).toMatch(/already on their way/);

    const withdrawn = await http
      .delete(`/requests/${requestId}/pledge`)
      .set(as('oNeg2km'))
      .expect(200);
    expect(withdrawn.body).toMatchObject({
      status: 'OPEN',
      unitsPledged: 0,
      myPledge: 'CANCELLED',
    });

    // Before pledging, a donor doesn't see the requester's contact details.
    const before = await http
      .get(`/requests/${requestId}`)
      .set(as('bPos7km'))
      .expect(200);
    expect(before.body.contact).toBeNull();

    const pledged = await http
      .post(`/requests/${requestId}/pledge`)
      .set(as('bPos7km'))
      .expect(200);
    expect(pledged.body.contact).toEqual({
      name: 'E2E requester',
      phone: '+923331112233',
    });
  });

  it('shares contact details of pledged donors only with the requester', async () => {
    const own = await http
      .get(`/requests/${requestId}`)
      .set(as('requester'))
      .expect(200);
    expect(own.body).toMatchObject({
      status: 'COVERED',
      unitsPledged: 1,
      contactPhone: '+923331112233',
    });
    expect(own.body.pledges).toEqual([
      {
        id: expect.any(String),
        status: 'GOING',
        donor: { name: 'E2E bPos7km', phone: '+923001234567' },
        distanceKm: 7,
        pledgedAt: expect.any(String),
        donatedAt: null,
      },
    ]);
    // Donors who were alerted but are not coming (or withdrew) stay anonymous, and no one's location is shown.
    expect(JSON.stringify(own.body)).not.toMatch(
      /oNeg2km|oPos20km|userId|donorId/,
    );
  });

  it('pushes live changes to the requester and alerted donors only', async () => {
    const port = (app.getHttpServer().address() as { port: number }).port;
    const connect = (key?: string) =>
      new Promise<Socket>((resolve, reject) => {
        const socket = io(`http://127.0.0.1:${port}/live`, {
          auth: key ? { token: tokens[key] } : {},
          transports: ['websocket'],
          forceNew: true,
          reconnection: false,
        });
        socket.once('ready', () => resolve(socket));
        socket.once('disconnect', () => reject(new Error('disconnected')));
        socket.once('connect_error', reject);
      });

    // Without a valid token the server closes the connection.
    await expect(connect()).rejects.toThrow();

    const [requester, alerted, notAlerted] = await Promise.all([
      connect('requester'),
      connect('oPos20km'),
      connect('aPos1km'),
    ]);
    try {
      let strangerHeard = false;
      notAlerted.on('request.changed', () => (strangerHeard = true));

      const heard = Promise.all([nextChange(requester), nextChange(alerted)]);
      await http
        .delete(`/requests/${requestId}/pledge`)
        .set(as('bPos7km'))
        .expect(200);
      expect(await heard).toEqual([{ id: requestId }, { id: requestId }]);

      const heardAgain = nextChange(requester);
      await http
        .post(`/requests/${requestId}/pledge`)
        .set(as('bPos7km'))
        .expect(200);
      expect(await heardAgain).toEqual({ id: requestId });

      await new Promise((r) => setTimeout(r, 300));
      expect(strangerHeard).toBe(false);
    } finally {
      for (const s of [requester, alerted, notAlerted]) s.disconnect();
    }
  });

  it('lets only one of two donors take the last unit when they pledge at the same moment', async () => {
    const res = await http
      .post('/requests')
      .set(as('requester'))
      .send({ ...newRequest, urgency: 'URGENT' })
      .expect(201);
    const results = await Promise.all([
      http.post(`/requests/${res.body.id}/pledge`).set(as('oNeg2km')),
      http.post(`/requests/${res.body.id}/pledge`).set(as('oPos20km')),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(
      await prisma.pledge.count({
        where: { requestId: res.body.id, status: 'GOING' },
      }),
    ).toBe(1);
    secondRequestId = res.body.id;
  });

  it('records a donation: the request is fulfilled and the donor rests for 90 days', async () => {
    const own = await http
      .get(`/requests/${secondRequestId}`)
      .set(as('requester'))
      .expect(200);
    const [pledge] = own.body.pledges;
    const donorKey = pledge.donor.name.replace('E2E ', '');

    // Only the requester can confirm it.
    await http
      .post(`/requests/${secondRequestId}/pledges/${pledge.id}/donated`)
      .set(as(donorKey))
      .expect(403);

    const res = await http
      .post(`/requests/${secondRequestId}/pledges/${pledge.id}/donated`)
      .set(as('requester'))
      .expect(200);
    expect(res.body.status).toBe('FULFILLED');
    expect(res.body.pledges[0]).toMatchObject({
      status: 'DONATED',
      donatedAt: expect.any(String),
    });

    const profile = await prisma.donorProfile.findUnique({
      where: { userId: ids[donorKey] },
    });
    expect(Date.now() - profile!.lastDonationAt!.getTime()).toBeLessThan(
      60_000,
    );

    // A recorded donation can't be withdrawn, and the donor is no longer eligible.
    await http
      .delete(`/requests/${secondRequestId}/pledge`)
      .set(as(donorKey))
      .expect(409);
    const fresh = await http
      .post('/requests')
      .set(as('requester'))
      .send(newRequest)
      .expect(201);
    const matched = await prisma.requestMatch.findMany({
      where: { requestId: fresh.body.id },
    });
    expect(matched.map((m) => m.donorId)).not.toContain(ids[donorKey]);
    expiringRequestId = fresh.body.id;
  });

  it('marks requests past their deadline as expired', async () => {
    await prisma.bloodRequest.update({
      where: { id: expiringRequestId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await app.get(RequestExpiryService).expireDue();
    const stored = await prisma.bloodRequest.findUnique({
      where: { id: expiringRequestId },
    });
    expect(stored!.status).toBe('EXPIRED');
  });

  it('lets the requester cancel, after which donors no longer see it', async () => {
    const res = await http
      .post(`/requests/${requestId}/cancel`)
      .set(as('requester'))
      .expect(200);
    expect(res.body.status).toBe('CANCELLED');
    const nearby = await http
      .get('/requests/nearby')
      .set(as('bPos7km'))
      .expect(200);
    expect(nearby.body.map((r: { id: string }) => r.id)).not.toContain(
      requestId,
    );
    await http
      .post(`/requests/${requestId}/pledge`)
      .set(as('oPos20km'))
      .expect(409);
  });

  it('lists the requester’s own requests', async () => {
    const res = await http
      .get('/requests/mine')
      .set(as('requester'))
      .expect(200);
    expect(res.body).toHaveLength(3);
  });

  it('lets a donor request blood, without matching them to their own request', async () => {
    // Fully eligible, so only being the requester can keep them out.
    await prisma.donorProfile.update({
      where: { userId: ids.oNeg2km },
      data: { lastDonationAt: null, available: true },
    });
    const res = await http
      .post('/requests')
      .set(as('oNeg2km'))
      .send(newRequest)
      .expect(201);
    const id = res.body.id as string;
    const matched = await prisma.requestMatch.findMany({
      where: { requestId: id },
    });
    expect(matched.map((m) => m.donorId)).not.toContain(ids.oNeg2km);

    const mine = await http
      .get('/requests/mine')
      .set(as('oNeg2km'))
      .expect(200);
    expect(mine.body.map((r: { id: string }) => r.id)).toEqual([id]);
    await http.post(`/requests/${id}/pledge`).set(as('oNeg2km')).expect(404);

    // Still only the owner's to manage.
    await http.post(`/requests/${id}/cancel`).set(as('requester')).expect(403);
    await http.post(`/requests/${id}/cancel`).set(as('oNeg2km')).expect(200);
  });

  describe('donors who become available after a request was posted', () => {
    const profile = {
      bloodGroup: 'B+',
      dateOfBirth: '1998-01-01',
      lastDonationAt: null,
      city: 'Quetta',
      location: north(3),
      notifyRadiusKm: 10,
      phone: '0300 1234567',
    };
    let id: string;
    const nearbyIds = async (key: string) =>
      (await http.get('/requests/nearby').set(as(key)).expect(200)).body.map(
        (r: { id: string }) => r.id,
      );
    const alertCount = (key: string) =>
      prisma.notification.count({
        where: {
          userId: ids[key],
          payload: { path: ['requestId'], equals: id },
        },
      });

    beforeAll(async () => {
      await makeUser('late', 'DONOR');
      await makeUser('lateWrongGroup', 'DONOR');
      await makeUser('lateFar', 'DONOR');
      await makeUser('rested', 'DONOR');
      // Posted by another account: 'requester' is close to its daily limit.
      await makeUser('requester2', 'REQUESTER');
      const res = await http
        .post('/requests')
        .set(as('requester2'))
        .send({ ...newRequest, unitsNeeded: 3 })
        .expect(201);
      id = res.body.id;
    });

    it('matches a new donor to the open request, once', async () => {
      const joined = vi.spyOn(app.get(AlertsService), 'donorsJoined');
      const before = await prisma.bloodRequest.findUnique({ where: { id } });
      await http.put('/donors/me').set(as('late')).send(profile).expect(200);

      expect(await nearbyIds('late')).toContain(id);
      expect(joined).toHaveBeenCalledWith(id, [ids.late]);
      const own = await http
        .get(`/requests/${id}`)
        .set(as('requester2'))
        .expect(200);
      expect(own.body.matchedDonors).toBe(before!.matchedDonors + 1);

      // Saving again, or pausing and resuming, doesn't alert them again.
      joined.mockClear();
      await http.put('/donors/me').set(as('late')).send(profile).expect(200);
      for (const available of [false, true])
        await http
          .patch('/donors/me/availability')
          .set(as('late'))
          .send({ available })
          .expect(200);
      expect(joined).not.toHaveBeenCalled();
      expect(await alertCount('late')).toBe(1);
      joined.mockRestore();
    });

    it('leaves out donors with the wrong group or outside their own alert distance', async () => {
      await http
        .put('/donors/me')
        .set(as('lateWrongGroup'))
        .send({ ...profile, bloodGroup: 'A+' })
        .expect(200);
      await http
        .put('/donors/me')
        .set(as('lateFar'))
        .send({ ...profile, location: north(20) })
        .expect(200);
      expect(await nearbyIds('lateWrongGroup')).not.toContain(id);
      expect(await nearbyIds('lateFar')).not.toContain(id);
    });

    it('adds a donor whose 90 days have ended when it searches again', async () => {
      await http
        .put('/donors/me')
        .set(as('rested'))
        .send({
          ...profile,
          lastDonationAt: daysAgo(30).toISOString().slice(0, 10),
        })
        .expect(200);
      expect(await nearbyIds('rested')).not.toContain(id);

      await prisma.donorProfile.update({
        where: { userId: ids.rested },
        data: { lastDonationAt: daysAgo(91) },
      });
      const service = app.get(LateDonorsService);
      expect(await service.topUp(id)).toBeGreaterThanOrEqual(1);
      expect(await nearbyIds('rested')).toContain(id);
      expect(await service.topUp(id)).toBe(0);
      expect(await alertCount('rested')).toBe(1);
    });

    it('counts alerts from zero when nobody matched at first', async () => {
      const res = await http
        .post('/requests')
        .set(as('requester2'))
        // Kharan desert: no donors for 25 km.
        .send({ ...newRequest, location: { lat: 28.0, lng: 64.0 } })
        .expect(201);
      expect(res.body.matchedDonors).toBe(0);
      await app.get(AlertsService).requestPosted(res.body.id);
      const own = await http
        .get(`/requests/${res.body.id}`)
        .set(as('requester2'))
        .expect(200);
      expect(own.body.alertedDonors).toBe(0);
    });

    it('does not add donors to a request that is closed', async () => {
      await http
        .post(`/requests/${id}/cancel`)
        .set(as('requester2'))
        .expect(200);
      await prisma.requestMatch.deleteMany({
        where: { requestId: id, donorId: ids.late },
      });
      expect(await app.get(LateDonorsService).topUp(id)).toBe(0);
      await http.put('/donors/me').set(as('late')).send(profile).expect(200);
      expect(await nearbyIds('late')).not.toContain(id);
    });
  });

  it('checks roles and input', async () => {
    // Hospitals post requests, but they are not donors.
    await makeUser('hospital', 'HOSPITAL');
    await http.get('/requests/mine').set(as('hospital')).expect(200);
    await http.get('/requests/nearby').set(as('hospital')).expect(403);
    await http.get('/donors/me').set(as('hospital')).expect(403);
    // Someone who was not matched can't pledge.
    await http
      .post(`/requests/${requestId}/pledge`)
      .set(as('requester'))
      .expect(404);
    await http.get('/requests/nearby').expect(401);
    await http.get(`/requests/${requestId}`).set(as('oNeg2km')).expect(200);
    await http.get('/requests/not-a-uuid').set(as('requester')).expect(400);

    const bad = await http
      .post('/requests')
      .set(as('requester'))
      .send({
        ...newRequest,
        unitsNeeded: 0,
        location: { lat: 51.5, lng: -0.12 },
      })
      .expect(400);
    expect(bad.body.message.join(' ')).toMatch(/unitsNeeded/);
  });
});
