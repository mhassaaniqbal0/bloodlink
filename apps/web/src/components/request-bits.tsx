import type { RequestStatus, Urgency } from '@/lib/types';

const STATUS: Record<RequestStatus, { label: string; className: string }> = {
  OPEN: { label: 'Needs donors', className: 'bg-red-100 text-red-800' },
  COVERED: { label: 'Donors on the way', className: 'bg-green-100 text-green-800' },
  FULFILLED: { label: 'Fulfilled', className: 'bg-green-100 text-green-800' },
  EXPIRED: { label: 'Expired', className: 'bg-stone-200 text-stone-700' },
  CANCELLED: { label: 'Cancelled', className: 'bg-stone-200 text-stone-700' },
};

const URGENCY: Record<Urgency, { label: string; className: string }> = {
  CRITICAL: { label: 'Critical', className: 'bg-red-700 text-white' },
  URGENT: { label: 'Urgent', className: 'bg-amber-100 text-amber-900' },
  NORMAL: { label: 'Normal', className: 'bg-stone-100 text-stone-700' },
};

export const URGENCY_LABEL = (u: Urgency) => URGENCY[u].label;

export function StatusBadge({ status }: { status: RequestStatus }) {
  const s = STATUS[status];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>{s.label}</span>;
}

export function UrgencyBadge({ urgency }: { urgency: Urgency }) {
  const u = URGENCY[urgency];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${u.className}`}>{u.label}</span>;
}

/** "3 of 4 units pledged" with a bar. */
export function PledgeProgress({ pledged, needed }: { pledged: number; needed: number }) {
  const pct = Math.min(100, Math.round((pledged / needed) * 100));
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="font-medium">
          {pledged} of {needed} {needed === 1 ? 'donor' : 'donors'} on the way
        </span>
        <span className="text-stone-500">{pct}%</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stone-200">
        <div className="h-full rounded-full bg-red-700 transition-all" style={{ width: `${pct}%` }} />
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
