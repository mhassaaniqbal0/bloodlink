import type { RequestStatus } from '@prisma/client';

/** A request past its deadline reads as EXPIRED even before a job marks it so. */
export function effectiveStatus(
  status: RequestStatus,
  expiresAt: Date,
  now: Date,
): RequestStatus {
  if (
    (status === 'OPEN' || status === 'COVERED') &&
    expiresAt.getTime() <= now.getTime()
  )
    return 'EXPIRED';
  return status;
}

/** Whether new pledges are accepted. */
export function acceptsPledges(
  status: RequestStatus,
  expiresAt: Date,
  now: Date,
): boolean {
  return effectiveStatus(status, expiresAt, now) === 'OPEN';
}
