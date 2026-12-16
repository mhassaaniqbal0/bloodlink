/** Search radii in km, tried in order until enough donors are found. */
export const SEARCH_RADII_KM = [5, 10, 25] as const;

/** Aim to notify this many donors per unit of blood requested. */
export const DONORS_PER_UNIT = 3;

export function targetDonorCount(unitsNeeded: number): number {
  return Math.max(1, unitsNeeded) * DONORS_PER_UNIT;
}

/**
 * Widen the search radius step by step until at least `target` donors are
 * found, or the largest radius has been tried.
 *
 * `findWithin` does the actual lookup (a PostGIS query in the API), which
 * keeps this rule easy to unit test.
 */
export async function findWithWideningRadius<T>(
  target: number,
  findWithin: (radiusKm: number) => Promise<T[]>,
  radii: readonly number[] = SEARCH_RADII_KM,
): Promise<{ radiusKm: number; results: T[] }> {
  let last = { radiusKm: radii[0], results: [] as T[] };
  for (const radiusKm of radii) {
    const results = await findWithin(radiusKm);
    last = { radiusKm, results };
    if (results.length >= target) break;
  }
  return last;
}
