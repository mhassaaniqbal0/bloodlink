import { createRequestSchema } from './request.schemas.js';

const valid = {
  patientName: '  Ayesha Khan ',
  bloodGroup: 'B+',
  unitsNeeded: 2,
  hospitalName: 'PIMS',
  city: 'Islamabad',
  contactPhone: '0300-1234567',
  location: { lat: 33.7, lng: 73.05 },
};

describe('createRequestSchema', () => {
  it('accepts a request and fills in defaults', () => {
    const r = createRequestSchema.parse(valid);
    expect(r).toMatchObject({
      patientName: 'Ayesha Khan',
      contactPhone: '+923001234567',
      urgency: 'URGENT',
      expiresInHours: 24,
    });
  });

  it.each([
    ['no units', { unitsNeeded: 0 }],
    ['too many units', { unitsNeeded: 11 }],
    ['fractional units', { unitsNeeded: 1.5 }],
    ['unknown blood group', { bloodGroup: 'C+' }],
    ['a pin outside Pakistan', { location: { lat: 51.5, lng: -0.12 } }],
    ['an unsupported duration', { expiresInHours: 7 }],
    ['an unknown urgency', { urgency: 'SOON' }],
    ['an unexpected field', { status: 'COVERED' }],
    ['a missing contact number', { contactPhone: undefined }],
    ['a landline contact number', { contactPhone: '051 1234567' }],
  ])('rejects %s', (_label, change) => {
    expect(createRequestSchema.safeParse({ ...valid, ...change }).success).toBe(
      false,
    );
  });
});
