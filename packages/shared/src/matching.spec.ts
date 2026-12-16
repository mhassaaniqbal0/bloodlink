import { describe, expect, it, vi } from 'vitest';
import { findWithWideningRadius, targetDonorCount } from './matching.js';

describe('targetDonorCount', () => {
  it('asks for 3 donors per unit, at least 3', () => {
    expect(targetDonorCount(1)).toBe(3);
    expect(targetDonorCount(2)).toBe(6);
    expect(targetDonorCount(0)).toBe(3);
  });
});

describe('findWithWideningRadius', () => {
  it('stops at the first radius with enough donors', async () => {
    const findWithin = vi.fn(async (km: number) => (km === 5 ? ['a', 'b', 'c'] : []));
    const result = await findWithWideningRadius(3, findWithin);
    expect(result).toEqual({ radiusKm: 5, results: ['a', 'b', 'c'] });
    expect(findWithin).toHaveBeenCalledTimes(1);
  });

  it('widens 5 -> 10 -> 25 km until the target is met', async () => {
    const byRadius: Record<number, string[]> = { 5: ['a'], 10: ['a', 'b'], 25: ['a', 'b', 'c', 'd'] };
    const findWithin = vi.fn(async (km: number) => byRadius[km]);
    const result = await findWithWideningRadius(3, findWithin);
    expect(result.radiusKm).toBe(25);
    expect(result.results).toHaveLength(4);
    expect(findWithin.mock.calls.map(([km]) => km)).toEqual([5, 10, 25]);
  });

  it('returns what the largest radius found when the target is never met', async () => {
    const result = await findWithWideningRadius(10, async (km) => (km === 25 ? ['a'] : []));
    expect(result).toEqual({ radiusKm: 25, results: ['a'] });
  });
});
