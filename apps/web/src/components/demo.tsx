'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { textLink } from './ui';

/** Lets someone look around without an account. Each visitor gets their own private demo. */
export function TryDemo() {
  const { startDemo } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setPending(true);
    setError(null);
    try {
      await startDemo();
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start the demo. Please try again.');
      setPending(false);
    }
  }

  return (
    <div className="text-sm text-stone-600">
      Just looking?{' '}
      <button type="button" className={`py-2 ${textLink}`} onClick={start} disabled={pending}>
        {pending ? 'Setting up your demo…' : 'Try the demo'}
      </button>
      {pending ? null : ", no account needed"}
      {error ? (
        <p className="mt-1 text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Shown on every page of a demo, so nobody mistakes it for real requests. */
export function DemoBanner() {
  const { user } = useAuth();
  if (!user?.demo) return null;
  return (
    <p className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm text-amber-950">
      You are in a private demo. The people and requests are made up, and it is deleted after 24 hours.
    </p>
  );
}
