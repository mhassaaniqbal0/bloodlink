import { BLOOD_GROUPS } from '@bloodlink/shared';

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
          className={`rounded-lg border py-2 text-sm font-semibold ${
            value === o ? 'border-red-700 bg-red-50 text-red-800' : 'border-stone-300 bg-white text-stone-700 hover:border-red-700'
          }`}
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
          className={`rounded-lg border py-2.5 text-base font-bold ${
            value === g ? 'border-red-700 bg-red-700 text-white' : 'border-stone-300 bg-white text-stone-800 hover:border-red-700'
          }`}
        >
          {g}
        </button>
      ))}
    </div>
  );
}
