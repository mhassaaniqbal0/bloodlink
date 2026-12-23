'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Card, Field, FormError, Input, textLink } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

type Role = 'DONOR' | 'REQUESTER';

const roles: { value: Role; title: string; body: string }[] = [
  { value: 'DONOR', title: 'I want to donate', body: 'Get alerts when someone nearby needs your blood group.' },
  { value: 'REQUESTER', title: 'I need blood', body: 'Post requests for a patient and reach donors nearby.' },
];

export default function SignupPage() {
  const { signUp } = useAuth();
  const router = useRouter();
  const [role, setRole] = useState<Role>('DONOR');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const phone = String(form.get('phone') ?? '').trim();
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      const user = await signUp({
        name: String(form.get('name')),
        email: String(form.get('email')),
        password: String(form.get('password')),
        ...(phone ? { phone } : {}),
        role,
      });
      router.push(user.role === 'DONOR' ? '/onboarding' : '/requests/new');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError('Could not create your account. Please try again.');
      }
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <h1 className="text-3xl font-medium">Create your account</h1>
        <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-2 text-sm font-medium text-stone-800">What brings you here?</legend>
            {roles.map((r) => (
              <label
                key={r.value}
                className={`cursor-pointer rounded-lg border p-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-stone-900 ${
                  role === r.value ? 'border-stone-900 bg-stone-100 ring-1 ring-stone-900' : 'border-stone-300 bg-white hover:bg-stone-50'
                }`}
              >
                <input
                  type="radio"
                  name="role"
                  value={r.value}
                  checked={role === r.value}
                  onChange={() => setRole(r.value)}
                  className="sr-only"
                />
                <span className="block font-medium">{r.title}</span>
                <span className="mt-1 block text-stone-600">{r.body}</span>
              </label>
            ))}
            <p className="col-span-2 text-sm text-stone-500">This only decides where you start. You can do both.</p>
          </fieldset>
          <FormError message={error} />
          <Field label="Full name" error={fieldErrors.name}>
            <Input name="name" autoComplete="name" required invalid={!!fieldErrors.name} />
          </Field>
          <Field label="Email" error={fieldErrors.email}>
            <Input name="email" type="email" autoComplete="email" required invalid={!!fieldErrors.email} />
          </Field>
          <Field label="Mobile number (optional)" error={fieldErrors.phone} hint="e.g. 0300 1234567">
            <Input name="phone" type="tel" autoComplete="tel" invalid={!!fieldErrors.phone} />
          </Field>
          <Field label="Password" error={fieldErrors.password} hint="At least 8 characters">
            <Input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              invalid={!!fieldErrors.password}
            />
          </Field>
          <Button type="submit" disabled={pending}>
            {pending ? 'Creating account…' : 'Create account'}
          </Button>
        </form>
        <p className="mt-6 text-sm text-stone-600">
          Already have an account?{' '}
          <Link href="/login" className={textLink}>
            Log in
          </Link>
        </p>
      </Card>
    </div>
  );
}
