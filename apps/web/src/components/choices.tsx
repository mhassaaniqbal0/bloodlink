import { BLOOD_GROUPS } from '@bloodlink/shared';
import { formatGroup } from '@/lib/blood';

const option = 'h-11 rounded-lg border font-medium transition-colors';
const idle = 'border-stone-300 bg-white text-stone-800 hover:bg-stone-100';

/** A row of toggle buttons for picking one option. */
export function ChoiceButtons<T extends string | number>({
  options,
  value,
  onChange,
  label = String,
  columns = 4,
}: {
  options: readonly T[];
  value: T | null;
  onChange: (v: T) => void;
  label?: (v: T) => string;
  columns?: number;
}) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          aria-pressed={value === o}
          className={`${option} text-sm ${value === o ? 'border-stone-900 bg-stone-900 text-white' : idle}`}
        >
          {label(o)}
        </button>
      ))}
    </div>
  );
}

/** The eight blood groups as large buttons. */
export function BloodGroupPicker({ value, onChange }: { value: string; onChange: (g: string) => void }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {BLOOD_GROUPS.map((g) => (
        <button
          key={g}
          type="button"
          onClick={() => onChange(g)}
          aria-pressed={value === g}
          className={`${option} text-base ${value === g ? 'border-red-700 bg-red-700 text-white' : idle}`}
        >
          {formatGroup(g)}
        </button>
      ))}
    </div>
  );
}
