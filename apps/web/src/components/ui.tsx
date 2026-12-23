import Link from 'next/link';
import { useId, type ComponentProps, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

/**
 * A labelled form control. Set `group` when the children are several buttons:
 * inside a real <label>, clicking the label text presses the first button.
 */
export function Field({
  label,
  error,
  hint,
  group = false,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  group?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const body = (
    <>
      <span id={id} className="font-medium text-stone-800">
        {label}
      </span>
      {children}
      {error ? (
        <span className="text-red-700" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="text-stone-500">{hint}</span>
      ) : null}
    </>
  );
  const className = 'flex flex-col gap-2 text-sm';
  return group ? (
    <div role="group" aria-labelledby={id} className={className}>
      {body}
    </div>
  ) : (
    <label className={className}>{body}</label>
  );
}

export const control =
  'min-h-11 rounded-lg border border-stone-300 bg-white px-3 py-2 text-base text-stone-900 outline-none transition-colors focus:border-stone-900 focus:ring-2 focus:ring-stone-900/15 aria-[invalid=true]:border-red-700';

export function Input({ invalid, ...props }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input aria-invalid={invalid || undefined} className={control} {...props} />;
}

export function Select({ invalid, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return <select aria-invalid={invalid || undefined} className={control} {...props} />;
}

type Variant = 'primary' | 'secondary';

const buttonStyles = (variant: Variant) =>
  `inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium transition-[background-color,transform] active:scale-[0.98] disabled:cursor-not-allowed ${
    variant === 'primary'
      ? 'bg-red-700 text-white hover:bg-red-800 disabled:bg-red-700/50'
      : 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 disabled:opacity-50'
  }`;

export function Button({
  variant = 'primary',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button className={buttonStyles(variant)} {...props} />;
}

/** A link that looks like a button. */
export function ButtonLink({ variant = 'primary', ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={buttonStyles(variant)} {...props} />;
}

/** For links and small actions inside text. */
export const textLink =
  'font-medium text-stone-900 underline decoration-stone-400 underline-offset-4 transition-colors hover:decoration-stone-900';

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
      {message}
    </p>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-stone-900/10 bg-white p-6 ${className}`}>{children}</div>;
}
