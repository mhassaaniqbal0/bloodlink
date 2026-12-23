// Seeds fake donors around Islamabad/Rawalpindi plus two demo accounts.
// Run with: npm run db:seed -w api
import { PrismaClient, BloodGroup, Role } from '@prisma/client';
import { PasswordHasher } from '@nestjs/authentication';

const prisma = new PrismaClient();

const CENTRES = [
  { city: 'Islamabad', lat: 33.6844, lng: 73.0479 },
  { city: 'Rawalpindi', lat: 33.5651, lng: 73.0169 },
];

// Rough real-world spread of blood groups in Pakistan, so matching feels realistic.
const GROUP_WEIGHTS: [BloodGroup, number][] = [
  ['B_POS', 33], ['O_POS', 29], ['A_POS', 22], ['AB_POS', 8],
  ['B_NEG', 3], ['O_NEG', 2], ['A_NEG', 2], ['AB_NEG', 1],
];

// Small deterministic random generator so every seed run gives the same data.
let state = 42;
const rand = () => ((state = (state * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);

function pickGroup(): BloodGroup {
  let roll = rand() * 100;
  for (const [group, weight] of GROUP_WEIGHTS) {
    if ((roll -= weight) < 0) return group;
  }
  return 'O_POS';
}

/** Random point within `maxKm` of a centre. */
function nearby(lat: number, lng: number, maxKm: number) {
  const distance = Math.sqrt(rand()) * maxKm;
  const angle = rand() * 2 * Math.PI;
  const dLat = (distance * Math.cos(angle)) / 111;
  const dLng = (distance * Math.sin(angle)) / (111 * Math.cos((lat * Math.PI) / 180));
  return { lat: lat + dLat, lng: lng + dLng };
}

async function createDonor(opts: {
  name: string; email: string; passwordHash: string; role: Role; phone: string;
  bloodGroup: BloodGroup; dateOfBirth: Date; lastDonationAt: Date | null;
  city: string; lat: number; lng: number;
}) {
  const user = await prisma.user.create({
    data: { name: opts.name, email: opts.email, passwordHash: opts.passwordHash, phone: opts.phone, role: opts.role, verifiedAt: new Date() },
  });
  // `location` is a PostGIS column Prisma can't write directly, so use raw SQL.
  await prisma.$executeRaw`
    INSERT INTO "DonorProfile" ("userId", "bloodGroup", "dateOfBirth", "lastDonationAt", "available", "city", "location", "notifyRadiusKm", "updatedAt")
    VALUES (${user.id}, ${opts.bloodGroup}::"BloodGroup", ${opts.dateOfBirth}, ${opts.lastDonationAt}, true, ${opts.city},
            ST_SetSRID(ST_MakePoint(${opts.lng}, ${opts.lat}), 4326)::geography, 10, now())`;
  return user;
}

async function main() {
  // Seeding wipes every account, so stop if any real ones are here.
  const real = await prisma.user.count({ where: { NOT: { email: { endsWith: '.bloodlink' } } } });
  if (real > 0) throw new Error(`This database has ${real} real account(s). Seeding would delete them, so nothing was changed.`);

  const demoPassword = process.env.SEED_DEMO_PASSWORD ?? 'bloodlink-demo';
  const passwordHash = await new PasswordHasher().hash(demoPassword);

  await prisma.refreshToken.deleteMany();
  await prisma.revokedTokenFamily.deleteMany();
  await prisma.pledge.deleteMany();
  await prisma.bloodRequest.deleteMany();
  await prisma.donorProfile.deleteMany();
  await prisma.user.deleteMany();

  // Demo accounts shown on the login page.
  await createDonor({
    name: 'Demo Donor', email: 'donor@demo.bloodlink', passwordHash, role: 'DONOR', phone: '+923001234567',
    bloodGroup: 'O_NEG', dateOfBirth: new Date('1998-03-14'), lastDonationAt: null,
    city: 'Islamabad', lat: 33.7077, lng: 73.0498, // F-7
  });
  await prisma.user.create({
    data: {
      name: 'Demo Requester', email: 'requester@demo.bloodlink', passwordHash, role: 'REQUESTER',
      phone: '+923111234567', verifiedAt: new Date(),
    },
  });

  // 80 fake donors.
  const today = Date.now();
  for (let i = 1; i <= 80; i++) {
    const centre = CENTRES[i % CENTRES.length];
    const { lat, lng } = nearby(centre.lat, centre.lng, 20);
    const age = 18 + Math.floor(rand() * 40);
    const donatedDaysAgo = rand() < 0.3 ? Math.floor(rand() * 200) : null;
    await createDonor({
      name: `Test Donor ${i}`,
      email: `donor${i}@seed.bloodlink`,
      passwordHash,
      // Made-up test numbers: the seed is for local and demo data only.
      phone: `+92300000${String(i).padStart(4, '0')}`,
      role: 'DONOR',
      bloodGroup: pickGroup(),
      dateOfBirth: new Date(today - age * 365.25 * 86_400_000),
      lastDonationAt: donatedDaysAgo === null ? null : new Date(today - donatedDaysAgo * 86_400_000),
      city: centre.city,
      lat,
      lng,
    });
  }

  console.log('Seeded 2 demo accounts and 80 donors.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
