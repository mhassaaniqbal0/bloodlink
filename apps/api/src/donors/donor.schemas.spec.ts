import { donorProfileSchema } from './donor.schemas.js';

const yearsAgo = (n: number) => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - n);
  return d.toISOString().slice(0, 10);
};

const valid = {
  bloodGroup: 'B+',
  dateOfBirth: yearsAgo(25),
  city: 'Islamabad',
  phone: '0300 1234567',
  location: { lat: 33.7077, lng: 73.0498 },
};

describe('donorProfileSchema', () => {
  it('accepts a valid profile and fills in defaults', () => {
    const out = donorProfileSchema.parse(valid);
    expect(out).toMatchObject({ bloodGroup: 'B+', available: true, notifyRadiusKm: 10, lastDonationAt: null });
    expect(out.dateOfBirth).toBeInstanceOf(Date);
  });

  it('rejects an unknown blood group', () => {
    expect(donorProfileSchema.safeParse({ ...valid, bloodGroup: 'C+' }).success).toBe(false);
  });

  it.each([[17], [61]])('rejects donors aged %i', (age) => {
    const res = donorProfileSchema.safeParse({ ...valid, dateOfBirth: yearsAgo(age) });
    expect(res.success).toBe(false);
    expect(JSON.stringify(res.error?.issues)).toContain('dateOfBirth');
  });

  it('rejects a last donation in the future', () => {
    expect(donorProfileSchema.safeParse({ ...valid, lastDonationAt: '2999-01-01' }).success).toBe(false);
  });

  it('rejects a map pin outside Pakistan (London)', () => {
    expect(donorProfileSchema.safeParse({ ...valid, location: { lat: 51.5, lng: -0.12 } }).success).toBe(false);
  });

  it('only allows the listed alert radii', () => {
    expect(donorProfileSchema.safeParse({ ...valid, notifyRadiusKm: 25 }).success).toBe(true);
    expect(donorProfileSchema.safeParse({ ...valid, notifyRadiusKm: 7 }).success).toBe(false);
  });
});

describe('donorProfileSchema phone', () => {
  it('requires a Pakistani mobile number, so requesters can reach donors who pledge', () => {
    const { phone: _phone, ...withoutPhone } = valid;
    expect(donorProfileSchema.safeParse(withoutPhone).success).toBe(false);
    expect(donorProfileSchema.safeParse({ ...valid, phone: '12345' }).success).toBe(false);
  });
});
