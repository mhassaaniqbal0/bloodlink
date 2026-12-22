import { toView } from './donors.service.js';

const now = new Date('2026-12-18T12:00:00Z');
const row = {
  bloodGroup: 'O_NEG' as const,
  dateOfBirth: new Date('1998-03-14T00:00:00Z'),
  lastDonationAt: null as Date | null,
  available: true,
  city: 'Islamabad',
  lat: 33.7077,
  lng: 73.0498,
  notifyRadiusKm: 10,
  updatedAt: now,
  phone: '+923001234567',
};

describe('toView', () => {
  it('shows the blood group as "O-" and dates as YYYY-MM-DD', () => {
    const view = toView(row, now);
    expect(view).toMatchObject({ bloodGroup: 'O-', dateOfBirth: '1998-03-14', location: { lat: 33.7077, lng: 73.0498 } });
    expect(view.eligibility).toEqual({ eligible: true });
  });

  it('says when a donor who gave recently can donate again', () => {
    const view = toView({ ...row, lastDonationAt: new Date('2026-11-01T00:00:00Z') }, now);
    expect(view.eligibility).toEqual({ eligible: false, reason: 'donated-recently', eligibleFrom: '2027-01-30' });
  });

  it('marks paused donors as unavailable', () => {
    expect(toView({ ...row, available: false }, now).eligibility).toMatchObject({ eligible: false, reason: 'unavailable' });
  });
});
