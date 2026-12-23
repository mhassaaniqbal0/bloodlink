import type { RequestStatus, Urgency } from '@/lib/types';

const STATUS: Record<RequestStatus, { label: string; dot: string }> = {
  OPEN: { label: 'Needs donors', dot: 'bg-amber-500' },
  COVERED: { label: 'Donors on the way', dot: 'bg-green-600' },
  FULFILLED: { label: 'Fulfilled', dot: 'bg-green-600' },
  EXPIRED: { label: 'Expired', dot: 'bg-stone-400' },
  CANCELLED: { label: 'Cancelled', dot: 'bg-stone-400' },
};

const URGENCY: Record<Urgency, string> = { CRITICAL: 'Critical', URGENT: 'Urgent', NORMAL: 'Normal' };

export const URGENCY_LABEL = (u: Urgency) => URGENCY[u];

/** Donors can still respond, or are on their way. */
export const isLive = (status: RequestStatus) => status === 'OPEN' || status === 'COVERED';

/** Status and urgency on one line. Only a critical request that is still live gets the red tag. */
export function RequestState({ status, urgency }: { status: RequestStatus; urgency: Urgency }) {
  const s = STATUS[status];
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="flex items-center gap-2 font-medium">
        <span aria-hidden className={`h-2 w-2 rounded-full ${s.dot}`} />
        {s.label}
      </span>
      {urgency === 'CRITICAL' && isLive(status) ? (
        <span className="rounded bg-red-700 px-2 text-xs font-medium leading-5 text-white">Critical</span>
      ) : (
        <span className="text-stone-500">{URGENCY[urgency]}</span>
      )}
    </p>
  );
}

function progressText(status: RequestStatus, pledged: number, needed: number): string {
  const donors = needed === 1 ? 'donor' : 'donors';
  if (isLive(status)) return `${pledged} of ${needed} ${donors} on the way`;
  if (status === 'FULFILLED') return needed === 1 ? 'The donation is recorded' : `All ${needed} donations are recorded`;
  return `${pledged} of ${needed} ${donors} had responded`;
}

/** "3 of 4 donors on the way", with one block for each unit needed. */
export function PledgeProgress({
  status,
  pledged,
  needed,
}: {
  status: RequestStatus;
  pledged: number;
  needed: number;
}) {
  const filled = isLive(status) || status === 'FULFILLED' ? 'bg-green-600' : 'bg-stone-400';
  return (
    <div>
      <p className="text-sm tabular-nums text-stone-600">{progressText(status, pledged, needed)}</p>
      <div aria-hidden className="mt-2 flex gap-1">
        {Array.from({ length: needed }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-sm transition-colors ${i < pledged ? filled : 'bg-stone-200'}`} />
        ))}
      </div>
    </div>
  );
}

/** "in 5 h" / "in 40 min" / "ended". */
export function timeLeft(iso: string, now = Date.now()): string {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return 'ended';
  const min = Math.round(ms / 60_000);
  if (min < 60) return `in ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `in ${h} h` : `in ${Math.round(h / 24)} days`;
}

/** "5 min ago" / "2 h ago". */
export function timeAgo(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}
