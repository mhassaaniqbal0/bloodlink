import { formatGroup } from '@/lib/blood';

const SIZES = {
  sm: { box: 'w-18', group: 'h-10 text-xl', rh: 'text-[11px] leading-5' },
  lg: { box: 'w-24', group: 'h-16 text-4xl', rh: 'text-xs leading-6' },
};

/**
 * A blood group drawn like the label on a blood bag: the group large, the Rh
 * type in a strip below. The strip is solid for positive and open for negative,
 * so the two can be told apart at a glance.
 */
export function BloodLabel({ group, size = 'sm' }: { group: string; size?: keyof typeof SIZES }) {
  const s = SIZES[size];
  const positive = group.endsWith('+');
  return (
    <span
      role="img"
      aria-label={`Blood group ${group.slice(0, -1)} ${positive ? 'positive' : 'negative'}`}
      className={`inline-flex shrink-0 flex-col overflow-hidden rounded-md border border-red-700 bg-white text-center text-red-700 ${s.box}`}
    >
      <span className={`flex items-center justify-center font-medium ${s.group}`}>{formatGroup(group)}</span>
      <span className={`border-t border-red-700 ${s.rh} ${positive ? 'bg-red-700 text-white' : 'bg-white'}`}>
        Rh {positive ? 'positive' : 'negative'}
      </span>
    </span>
  );
}
