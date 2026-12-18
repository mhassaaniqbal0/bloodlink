import { acceptsPledges, effectiveStatus } from './request-status.js';

const now = new Date('2026-12-18T12:00:00Z');
const later = new Date('2026-12-18T18:00:00Z');
const earlier = new Date('2026-12-18T06:00:00Z');

describe('request status', () => {
  it('reads open and covered requests past their deadline as expired', () => {
    expect(effectiveStatus('OPEN', earlier, now)).toBe('EXPIRED');
    expect(effectiveStatus('COVERED', earlier, now)).toBe('EXPIRED');
    expect(effectiveStatus('OPEN', later, now)).toBe('OPEN');
  });

  it('keeps final statuses as they are', () => {
    expect(effectiveStatus('CANCELLED', earlier, now)).toBe('CANCELLED');
    expect(effectiveStatus('FULFILLED', earlier, now)).toBe('FULFILLED');
  });

  it('accepts pledges only while open and before the deadline', () => {
    expect(acceptsPledges('OPEN', later, now)).toBe(true);
    expect(acceptsPledges('OPEN', now, now)).toBe(false);
    expect(acceptsPledges('COVERED', later, now)).toBe(false);
    expect(acceptsPledges('CANCELLED', later, now)).toBe(false);
  });
});
